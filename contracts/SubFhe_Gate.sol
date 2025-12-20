pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract SubFhe_Gate is ZamaEthereumConfig {
    
    struct Subscription {
        string contentId;               
        euint32 encryptedAccess;        
        uint256 subscriptionDate;       
        uint256 expirationDate;        
        address subscriber;            
        bool isActive;                 
        uint32 decryptedAccess;        
        bool isVerified;               
    }
    
    mapping(string => Subscription) public subscriptions;
    mapping(address => string[]) public userSubscriptions;
    
    event SubscriptionCreated(string indexed contentId, address indexed subscriber);
    event AccessVerified(string indexed contentId, uint32 decryptedAccess);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createSubscription(
        string calldata contentId,
        externalEuint32 encryptedAccess,
        bytes calldata inputProof,
        uint256 expirationDate
    ) external {
        require(bytes(subscriptions[contentId].contentId).length == 0, "Subscription already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedAccess, inputProof)), "Invalid encrypted input");
        
        subscriptions[contentId] = Subscription({
            contentId: contentId,
            encryptedAccess: FHE.fromExternal(encryptedAccess, inputProof),
            subscriptionDate: block.timestamp,
            expirationDate: expirationDate,
            subscriber: msg.sender,
            isActive: true,
            decryptedAccess: 0,
            isVerified: false
        });
        
        FHE.allowThis(subscriptions[contentId].encryptedAccess);
        FHE.makePubliclyDecryptable(subscriptions[contentId].encryptedAccess);
        
        userSubscriptions[msg.sender].push(contentId);
        
        emit SubscriptionCreated(contentId, msg.sender);
    }
    
    function verifyAccess(
        string calldata contentId, 
        bytes memory abiEncodedClearAccess,
        bytes memory decryptionProof
    ) external {
        require(bytes(subscriptions[contentId].contentId).length > 0, "Subscription does not exist");
        require(!subscriptions[contentId].isVerified, "Access already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(subscriptions[contentId].encryptedAccess);
        
        FHE.checkSignatures(cts, abiEncodedClearAccess, decryptionProof);
        
        uint32 decodedAccess = abi.decode(abiEncodedClearAccess, (uint32));
        
        subscriptions[contentId].decryptedAccess = decodedAccess;
        subscriptions[contentId].isVerified = true;
        
        emit AccessVerified(contentId, decodedAccess);
    }
    
    function getEncryptedAccess(string calldata contentId) external view returns (euint32) {
        require(bytes(subscriptions[contentId].contentId).length > 0, "Subscription does not exist");
        return subscriptions[contentId].encryptedAccess;
    }
    
    function getSubscription(string calldata contentId) external view returns (
        uint256 subscriptionDate,
        uint256 expirationDate,
        address subscriber,
        bool isActive,
        bool isVerified,
        uint32 decryptedAccess
    ) {
        require(bytes(subscriptions[contentId].contentId).length > 0, "Subscription does not exist");
        Subscription storage sub = subscriptions[contentId];
        
        return (
            sub.subscriptionDate,
            sub.expirationDate,
            sub.subscriber,
            sub.isActive,
            sub.isVerified,
            sub.decryptedAccess
        );
    }
    
    function getUserSubscriptions(address user) external view returns (string[] memory) {
        return userSubscriptions[user];
    }
    
    function renewSubscription(string calldata contentId, uint256 newExpirationDate) external {
        require(bytes(subscriptions[contentId].contentId).length > 0, "Subscription does not exist");
        require(msg.sender == subscriptions[contentId].subscriber, "Only subscriber can renew");
        
        subscriptions[contentId].expirationDate = newExpirationDate;
    }
    
    function cancelSubscription(string calldata contentId) external {
        require(bytes(subscriptions[contentId].contentId).length > 0, "Subscription does not exist");
        require(msg.sender == subscriptions[contentId].subscriber, "Only subscriber can cancel");
        
        subscriptions[contentId].isActive = false;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}