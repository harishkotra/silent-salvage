// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {
    FHE,
    ebool,
    euint8,
    euint16,
    externalEuint8
} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @notice Nine crew, three wrecks, three dives. Only site winners are publicly revealed.
contract SilentSalvage is ZamaEthereumConfig {
    struct Room {
        address[2] captains;
        uint8 dive; // 1..3, then 4 when complete
        uint8 mask; // bit per submitted seat
        uint8[2] score;
        euint8[2] reserve;
        euint8[3][2] orders;
        euint8[3] outcomes;
        uint8[3][3] log;
    }
    uint256 public roomCount;
    mapping(uint256 => Room) private rooms;
    event Opened(uint256 indexed id, address indexed captain);
    event Joined(uint256 indexed id, address indexed captain);
    event Ordered(uint256 indexed id, uint8 dive, uint8 seat);
    event Settled(uint256 indexed id, uint8 dive, uint8[3] outcomes);

    function create() external returns (uint256 id) {
        id = ++roomCount;
        Room storage r = rooms[id];
        r.captains[0] = msg.sender;
        r.dive = 1;
        initReserve(r, 0);
        emit Opened(id, msg.sender);
    }
    function join(uint256 id) external {
        Room storage r = rooms[id];
        require(
            r.dive == 1 &&
                r.captains[1] == address(0) &&
                msg.sender != r.captains[0],
            "Seat unavailable"
        );
        r.captains[1] = msg.sender;
        initReserve(r, 1);
        emit Joined(id, msg.sender);
    }
    function initReserve(Room storage r, uint8 seat) private {
        euint8 reserve = FHE.asEuint8(9);
        r.reserve[seat] = reserve;
        FHE.allowThis(reserve);
        FHE.allow(reserve, r.captains[seat]);
    }
    function board(
        uint256 id
    )
        external
        view
        returns (
            address[2] memory captains,
            uint8 dive,
            uint8 mask,
            uint8[2] memory score,
            uint8[3][3] memory log
        )
    {
        Room storage r = rooms[id];
        return (r.captains, r.dive, r.mask, r.score, r.log);
    }
    function myReserve(uint256 id) external view returns (euint8) {
        Room storage r = rooms[id];
        require(
            msg.sender == r.captains[0] || msg.sender == r.captains[1],
            "Captain only"
        );
        return r.reserve[msg.sender == r.captains[0] ? 0 : 1];
    }
    function order(
        uint256 id,
        uint8 dive,
        externalEuint8[3] calldata inputs,
        bytes calldata proof
    ) external {
        Room storage r = rooms[id];
        require(
            r.captains[1] != address(0) && r.dive == dive && dive <= 3,
            "Dive unavailable"
        );
        uint8 seat = msg.sender == r.captains[0] ? 0 : 1;
        require(
            r.captains[seat] == msg.sender && (r.mask & (1 << seat)) == 0,
            "Order unavailable"
        );
        euint8[3] memory crew;
        euint16 sum = FHE.asEuint16(0);
        for (uint8 i; i < 3; ++i) {
            crew[i] = FHE.fromExternal(inputs[i], proof);
            sum = FHE.add(sum, FHE.asEuint16(crew[i]));
        }
        ebool valid = FHE.le(sum, FHE.asEuint16(r.reserve[seat]));
        euint8 remaining = FHE.select(
            valid,
            FHE.sub(r.reserve[seat], FHE.asEuint8(sum)),
            r.reserve[seat]
        );
        r.reserve[seat] = remaining;
        FHE.allowThis(remaining);
        FHE.allow(remaining, msg.sender);
        for (uint8 i; i < 3; ++i) {
            euint8 count = FHE.select(valid, crew[i], FHE.asEuint8(0));
            r.orders[seat][i] = count;
            FHE.allowThis(count);
        }
        r.mask |= uint8(1 << seat);
        emit Ordered(id, dive, seat);
        if (r.mask == 3) {
            for (uint8 i; i < 3; ++i) {
                euint8 a = r.orders[0][i];
                euint8 b = r.orders[1][i];
                euint8 outcome = FHE.select(
                    FHE.gt(a, b),
                    FHE.asEuint8(1),
                    FHE.select(FHE.gt(b, a), FHE.asEuint8(2), FHE.asEuint8(0))
                );
                r.outcomes[i] = outcome;
                FHE.allowThis(outcome);
                FHE.makePubliclyDecryptable(outcome);
            }
        }
    }
    function outcomeHandles(
        uint256 id
    ) public view returns (bytes32[] memory handles) {
        Room storage r = rooms[id];
        require(r.mask == 3, "Await both orders");
        handles = new bytes32[](3);
        for (uint8 i; i < 3; ++i) handles[i] = euint8.unwrap(r.outcomes[i]);
    }
    function settle(
        uint256 id,
        uint8 dive,
        bytes calldata encoded,
        bytes calldata proof
    ) external {
        Room storage r = rooms[id];
        require(r.dive == dive, "Dive advanced");
        FHE.checkSignatures(outcomeHandles(id), encoded, proof);
        uint8[3] memory result = abi.decode(encoded, (uint8[3]));
        for (uint8 i; i < 3; ++i) {
            if (result[i] != 0)
                r.score[result[i] - 1] += i == 0 ? 2 : (i == 1 ? 3 : 5);
        }
        r.log[dive - 1] = result;
        r.mask = 0;
        ++r.dive;
        emit Settled(id, dive, result);
    }
}
