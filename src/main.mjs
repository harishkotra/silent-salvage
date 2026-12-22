import "./style.css";
import { initial, sum, valid, wrecks, opponent, resolve } from "./game.mjs";
import { survey, drawWreck } from "./chart.mjs";

const $ = (id) => document.getElementById(id);
const key = "silent-salvage:training:v1";
let training = initial();
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (
    stored &&
    stored.reserve?.length === 2 &&
    stored.reserve.every((n) => Number.isInteger(n) && n >= 0 && n <= 9) &&
    stored.score?.length === 2 &&
    stored.score.every((n) => Number.isInteger(n) && n >= 0 && n <= 30) &&
    Array.isArray(stored.log) &&
    stored.log.length <= 3 &&
    stored.log.every(
      (r) => r.length === 3 && r.every((n) => [0, 1, 2].includes(n)),
    ) &&
    valid(stored.draft, stored.reserve[0])
  )
    training = stored;
} catch {}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(training));
  } catch {}
}
let mode = "practice",
  session = null,
  roomId = null,
  board = null,
  reserve = null,
  orders = [0, 0, 0],
  busy = false;
const invite = new URL(location.href).searchParams.get("room");
const namePerSeat = () =>
  mode === "practice"
    ? ["You", "Rival captain"]
    : ["Port captain", "Starboard captain"];
function tell(s) {
  $("status").textContent = s;
}
function context() {
  if (mode === "practice")
    return {
      reserve: training.reserve[0],
      draft: training.draft,
      dive: training.log.length + 1,
      score: training.score,
      log: training.log,
      seat: 0,
      locked: training.log.length >= 3,
    };
  if (!board) return null;
  const locked =
    board.open ||
    board.seat < 0 ||
    board.dive > 3 ||
    !!(board.mask & (1 << board.seat)) ||
    reserve === null;
  return { ...board, locked, reserve, draft: orders };
}
const chart = document.createElement("canvas");
chart.className = "map";
chart.setAttribute("aria-hidden", "true");
document.querySelector(".chart").prepend(chart);
survey(chart);
wrecks.forEach((wreck, i) => {
  const el = document.createElement("article");
  el.className = "site";
  el.innerHTML =
    '<canvas class="wreck" aria-hidden="true"></canvas><h3></h3><p></p><div class="step"><button>−</button><output></output><button>+</button></div>';
  el.querySelector("h3").textContent = wreck.name;
  el.querySelector("p").textContent =
    wreck.depth + " m · " + wreck.value + " salvage";
  const buttons = el.querySelectorAll("button");
  buttons.forEach((b, j) => {
    b.setAttribute(
      "aria-label",
      (j ? "Add diver to " : "Remove diver from ") + wreck.name,
    );
    b.onclick = () => {
      const s = context();
      if (!s || busy || s.locked) return;
      const next = s.draft[i] + (j ? 1 : -1);
      if (next < 0 || (j && sum(s.draft) >= s.reserve)) return;
      s.draft[i] = next;
      if (mode === "practice") persist();
      render();
    };
  });
  $("sites").append(el);
  drawWreck(el.querySelector("canvas"), i);
});
function render() {
  const live = mode === "live",
    s = context(),
    names = namePerSeat();
  $("practice").setAttribute("aria-pressed", String(!live));
  $("live").setAttribute("aria-pressed", String(live));
  $("lobby").hidden = !live;
  $("table").hidden = !s;
  $("brief").textContent = session
    ? roomId
      ? "Room " +
        roomId +
        " · " +
        (board?.seat === 0
          ? "Port captain"
          : board?.seat === 1
            ? "Starboard captain"
            : "Spectator")
      : "Open a room or enter your partner’s room number."
    : import.meta.env.VITE_GAME_ADDRESS
      ? "Connect your Sepolia wallet to play with another captain."
      : "This build has no Sepolia contract address configured. Play a complete match in Practice.";
  $("connect").hidden = !!session || !import.meta.env.VITE_GAME_ADDRESS;
  $("create").hidden = !session;
  $("find").hidden = !session;
  $("join").hidden = !board?.open || board.seat !== -1;
  $("refresh").hidden = !board;
  $("unlock").hidden =
    !board ||
    board.open ||
    board.seat < 0 ||
    board.dive > 3 ||
    !!(board.mask & (1 << board.seat)) ||
    reserve !== null;
  for (const el of document.querySelectorAll("#lobby button,.modes button"))
    el.disabled = busy;
  if (!s) return;
  const done = s.dive > 3;
  $("round").textContent = done
    ? "Expedition complete"
    : "Dive " + s.dive + " / 3";
  document.querySelectorAll(".site").forEach((el, i) => {
    el.querySelector("output").textContent = s.draft[i];
    const bs = el.querySelectorAll("button");
    bs[0].disabled = busy || s.locked || !s.draft[i];
    bs[1].disabled = busy || s.locked || sum(s.draft) >= s.reserve;
  });
  const winning =
    s.score[0] === s.score[1]
      ? "Draw"
      : names[s.score[0] > s.score[1] ? 0 : 1] +
        (live ? " wins" : s.score[0] > s.score[1] ? " win" : " wins");
  let title = done
    ? winning
    : s.reserve === null
      ? "Private reserve"
      : s.reserve - sum(s.draft) + " divers in reserve";
  let hint =
    "Send more divers than your rival to claim a wreck. Spent divers stay below.";
  if (done) hint = "Final haul · " + s.score[0] + " to " + s.score[1] + ".";
  else if (live && board.open)
    hint = "Share the room URL with your second captain.";
  else if (live && board.mask === 3)
    hint = "Both encrypted orders are in. Reveal only the wreck outcomes.";
  else if (live && board.seat < 0)
    hint = "Watching the current dive. Refresh to read new results.";
  else if (live && s.locked)
    hint =
      (board.mask & (1 << board.seat)) !== 0
        ? "Orders sealed. Refresh after the other captain plays."
        : "Read your encrypted reserve to prepare orders.";
  $("orderTitle").textContent = title;
  $("hint").textContent = hint;
  $("send").textContent = done
    ? live
      ? "Open another room"
      : "Play again"
    : live && board.mask === 3
      ? "Reveal dive"
      : live
        ? "Seal encrypted orders"
        : "Launch dive";
  $("send").disabled =
    busy || (!done && s.locked && !(live && board.mask === 3));
  $("ledger").replaceChildren();
  names.forEach((name, i) => {
    const row = document.createElement("div");
    row.className = "ledgerRow";
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = name;
    dd.textContent = s.score[i] + " salvage";
    row.append(dt, dd);
    $("ledger").append(row);
  });
  $("log").replaceChildren();
  if (!s.log.length) {
    const p = document.createElement("p");
    p.textContent = "Your first haul appears here after both crews return.";
    $("log").append(p);
  }
  s.log.forEach((outcome, index) => {
    const row = document.createElement("div");
    row.className = "logRow";
    const label = document.createElement("strong"),
      detail = document.createElement("small");
    label.textContent = "Dive " + (index + 1);
    detail.textContent = outcome
      .map((n, i) => wrecks[i].name + " — " + (n ? names[n - 1] : "tie"))
      .join(" / ");
    row.append(label, detail);
    $("log").prepend(row);
  });
}
async function act(task) {
  if (busy) return;
  busy = true;
  tell("");
  render();
  try {
    await task();
  } catch (error) {
    tell(
      error.shortMessage ||
        error.message ||
        "Action failed. Refresh and try again.",
    );
  } finally {
    busy = false;
    render();
  }
}
async function readRoom(id) {
  const state = await session.board(id);
  if (
    roomId !== id ||
    board?.dive !== state.dive ||
    board?.seat !== state.seat ||
    (state.seat >= 0 && ((board.mask ^ state.mask) & (1 << state.seat)) !== 0)
  ) {
    reserve = null;
    orders = [0, 0, 0];
  }
  roomId = id;
  board = state;
  const url = new URL(location.href);
  url.searchParams.set("room", id);
  history.replaceState(null, "", url);
}
async function createRoom() {
  const id = await session.create();
  await readRoom(id);
  $("room").value = id;
  tell("Room opened. Share this URL with another captain.");
}
$("create").onclick = () => act(createRoom);
$("practice").onclick = () => {
  mode = "practice";
  tell("");
  render();
};
$("live").onclick = () => {
  mode = "live";
  tell("");
  render();
};
$("connect").onclick = () =>
  act(async () => {
    session = await (await import("./chain.mjs")).connect();
    if (invite && /^[1-9]\d{0,76}$/.test(invite)) await readRoom(invite);
  });
$("find").onsubmit = (e) => {
  e.preventDefault();
  act(async () => {
    const id = $("room").value.trim();
    if (!/^[1-9]\d{0,76}$/.test(id))
      throw Error("Enter a positive room number.");
    await readRoom(id);
  });
};
$("refresh").onclick = () => act(() => readRoom(roomId));
$("join").onclick = () =>
  act(async () => {
    await session.join(roomId);
    await readRoom(roomId);
  });
$("unlock").onclick = () =>
  act(async () => {
    const count = await session.reserve(roomId);
    if (!Number.isInteger(count) || count < 0 || count > 9)
      throw Error("Reserve could not be read. Refresh and retry.");
    reserve = count;
    tell("Private reserve ready.");
  });
$("send").onclick = () =>
  act(async () => {
    const s = context();
    if (!s) return;
    if (mode === "practice") {
      if (s.dive > 3) {
        training = initial();
        tell("New expedition started.");
      } else {
        training = resolve(
          training,
          s.draft,
          opponent(training.reserve[1], s.dive),
        );
        tell("Dive " + s.dive + " complete. See the dive log for each wreck.");
      }
      persist();
      return;
    }
    if (board.dive > 3) return createRoom();
    if (board.mask === 3) {
      tell("Requesting verified wreck outcomes…");
      await session.settle(roomId, board.dive);
    } else {
      tell("Encrypting orders. Confirm the transaction in your wallet.");
      await session.order(roomId, board.dive, [...s.draft]);
    }
    await readRoom(roomId);
    tell("Room updated.");
  });
$("rules").onclick = () => $("manual").showModal();
if (invite !== null) {
  mode = "live";
  if (/^[1-9]\d{0,76}$/.test(invite)) $("room").value = invite;
  else
    tell(
      "Invalid room invitation. Enter a positive room number after connecting.",
    );
}
window.ethereum?.on?.("accountsChanged", () => location.reload());
window.ethereum?.on?.("chainChanged", () => {
  if (session) location.reload();
});
render();
