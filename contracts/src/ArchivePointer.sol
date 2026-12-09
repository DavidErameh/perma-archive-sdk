// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ArchivePointer
/// @notice Maps a content SHA-256 to the Arweave transaction ID that stores it.
contract ArchivePointer {
    struct Pointer {
        address submitter;
        uint64 timestamp;
        string txId; // 43-char base64url Arweave/Irys id
    }

    error AlreadyAnchored(bytes32 contentHash);
    error InvalidTxId();

    event Anchored(bytes32 indexed contentHash, address indexed submitter, string txId, uint64 timestamp);

    mapping(bytes32 => Pointer) private _pointers;

    function anchor(bytes32 contentHash, string calldata txId) external {
        if (bytes(txId).length != 43) revert InvalidTxId();
        if (_pointers[contentHash].submitter != address(0)) revert AlreadyAnchored(contentHash);

        uint64 ts = uint64(block.timestamp);
        _pointers[contentHash] = Pointer({submitter: msg.sender, timestamp: ts, txId: txId});
        emit Anchored(contentHash, msg.sender, txId, ts);
    }

    /// @return pointer Zeroed struct (submitter == address(0)) if not anchored.
    function getPointer(bytes32 contentHash) external view returns (Pointer memory pointer) {
        pointer = _pointers[contentHash];
    }
}
