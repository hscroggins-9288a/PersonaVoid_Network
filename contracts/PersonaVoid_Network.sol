pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract PersonaVoidNetwork is ZamaEthereumConfig {
    
    struct SocialIdentity {
        string identifier;              
        euint32 encryptedReputation;    
        uint256 publicScore;            
        uint256 connectionCount;        
        string profileDescription;      
        address creator;                
        uint256 creationTimestamp;      
        uint32 decryptedReputation;     
        bool isVerified;                
    }
    
    mapping(string => SocialIdentity) public socialIdentities;
    string[] public identityIds;
    
    event IdentityCreated(string indexed identityId, address indexed creator);
    event ReputationVerified(string indexed identityId, uint32 decryptedValue);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createIdentity(
        string calldata identityId,
        string calldata identifier,
        externalEuint32 encryptedReputation,
        bytes calldata inputProof,
        uint256 publicScore,
        uint256 connectionCount,
        string calldata profileDescription
    ) external {
        require(bytes(socialIdentities[identityId].identifier).length == 0, "Identity already exists");
        require(FHE.isInitialized(FHE.fromExternal(encryptedReputation, inputProof)), "Invalid encrypted input");
        
        socialIdentities[identityId] = SocialIdentity({
            identifier: identifier,
            encryptedReputation: FHE.fromExternal(encryptedReputation, inputProof),
            publicScore: publicScore,
            connectionCount: connectionCount,
            profileDescription: profileDescription,
            creator: msg.sender,
            creationTimestamp: block.timestamp,
            decryptedReputation: 0,
            isVerified: false
        });
        
        FHE.allowThis(socialIdentities[identityId].encryptedReputation);
        FHE.makePubliclyDecryptable(socialIdentities[identityId].encryptedReputation);
        
        identityIds.push(identityId);
        emit IdentityCreated(identityId, msg.sender);
    }
    
    function verifyReputation(
        string calldata identityId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(socialIdentities[identityId].identifier).length > 0, "Identity does not exist");
        require(!socialIdentities[identityId].isVerified, "Reputation already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(socialIdentities[identityId].encryptedReputation);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        socialIdentities[identityId].decryptedReputation = decodedValue;
        socialIdentities[identityId].isVerified = true;
        
        emit ReputationVerified(identityId, decodedValue);
    }
    
    function getEncryptedReputation(string calldata identityId) external view returns (euint32) {
        require(bytes(socialIdentities[identityId].identifier).length > 0, "Identity does not exist");
        return socialIdentities[identityId].encryptedReputation;
    }
    
    function getIdentityData(string calldata identityId) external view returns (
        string memory identifier,
        uint256 publicScore,
        uint256 connectionCount,
        string memory profileDescription,
        address creator,
        uint256 creationTimestamp,
        bool isVerified,
        uint32 decryptedReputation
    ) {
        require(bytes(socialIdentities[identityId].identifier).length > 0, "Identity does not exist");
        SocialIdentity storage data = socialIdentities[identityId];
        
        return (
            data.identifier,
            data.publicScore,
            data.connectionCount,
            data.profileDescription,
            data.creator,
            data.creationTimestamp,
            data.isVerified,
            data.decryptedReputation
        );
    }
    
    function getAllIdentityIds() external view returns (string[] memory) {
        return identityIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}