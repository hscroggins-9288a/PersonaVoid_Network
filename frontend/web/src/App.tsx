import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface SocialTag {
  id: string;
  name: string;
  description: string;
  publicWeight: number;
  publicCategory: number;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue?: number;
  encryptedValueHandle?: string;
}

interface TagStat {
  totalTags: number;
  verifiedTags: number;
  avgWeight: number;
  recentTags: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [tags, setTags] = useState<SocialTag[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingTag, setCreatingTag] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newTagData, setNewTagData] = useState({ name: "", description: "", weight: "", category: "" });
  const [selectedTag, setSelectedTag] = useState<SocialTag | null>(null);
  const [decryptedData, setDecryptedData] = useState<{ weight: number | null; category: number | null }>({ weight: null, category: null });
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredTags, setFilteredTags] = useState<SocialTag[]>([]);
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [showStats, setShowStats] = useState(true);
  const [chartData, setChartData] = useState<number[]>([]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredTags(tags);
    } else {
      const filtered = tags.filter(tag =>
        tag.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tag.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tag.creator.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredTags(filtered);
    }
  }, [tags, searchQuery]);

  useEffect(() => {
    const weights = tags.map(tag => tag.publicWeight);
    setChartData(weights);
  }, [tags]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setTags([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const tagsList: SocialTag[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          tagsList.push({
            id: businessId,
            name: businessData.name,
            description: businessData.description,
            publicWeight: Number(businessData.publicValue1) || 0,
            publicCategory: Number(businessData.publicValue2) || 0,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setTags(tagsList);
      setFilteredTags(tagsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setTags([]);
      setFilteredTags([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to create tags" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please wait for FHEVM initialization to complete" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createTag = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingTag(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating encrypted social tag..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const weightValue = parseInt(newTagData.weight) || 0;
      const businessId = `tag-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, weightValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newTagData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newTagData.category) || 0,
        0,
        newTagData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Social tag created successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      setUserHistory(prev => [...prev, `Created tag: ${newTagData.name}`]);
      await loadData();
      setShowCreateModal(false);
      setNewTagData({ name: "", description: "", weight: "", category: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingTag(false); 
    }
  };

  const handleDecryptClick = async (tagId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to decrypt data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(tagId);
  };

  const decryptData = async (tagId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(tagId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(tagId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(tagId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption on-chain..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted and verified successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      setUserHistory(prev => [...prev, `Decrypted tag: ${tagId}`]);
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data is already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const checkAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract available");
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available and responding" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
      }
    } catch (e) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Contract availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const renderStats = (): TagStat => {
    const totalTags = tags.length;
    const verifiedTags = tags.filter(t => t.isVerified).length;
    const avgWeight = tags.length > 0 
      ? tags.reduce((sum, t) => sum + t.publicWeight, 0) / tags.length 
      : 0;
    const recentTags = tags.filter(t => 
      Date.now()/1000 - t.timestamp < 60 * 60 * 24 * 7
    ).length;

    return { totalTags, verifiedTags, avgWeight, recentTags };
  };

  const stats = renderStats();

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading encrypted social hub...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Ghost Social Identity Hub</h1>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={checkAvailability} 
            className="check-btn"
          >
            Check Availability
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + New Social Tag
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content">
        <div className="dashboard-grid">
          <div className="dashboard-left">
            {showStats && (
              <div className="stats-section glass-panel">
                <h2>Social Identity Stats</h2>
                <div className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-icon">🏷️</div>
                    <div className="stat-value">{stats.totalTags}</div>
                    <div className="stat-label">Total Tags</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">✅</div>
                    <div className="stat-value">{stats.verifiedTags}</div>
                    <div className="stat-label">Verified</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">📈</div>
                    <div className="stat-value">{stats.avgWeight.toFixed(1)}</div>
                    <div className="stat-label">Avg Weight</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">🆕</div>
                    <div className="stat-value">{stats.recentTags}</div>
                    <div className="stat-label">Recent (7d)</div>
                  </div>
                </div>
              </div>
            )}

            <div className="chart-section glass-panel">
              <h2>Tag Weight Distribution</h2>
              <div className="chart-container">
                {chartData.length > 0 ? (
                  <div className="chart-bars">
                    {chartData.map((value, index) => (
                      <div 
                        key={index} 
                        className="chart-bar"
                        style={{ height: `${Math.min(100, value * 10)}%` }}
                        title={`Tag ${index + 1}: ${value}`}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="no-chart-data">No data available</div>
                )}
              </div>
            </div>

            <div className="history-section glass-panel">
              <h2>User Operation History</h2>
              <div className="history-list">
                {userHistory.length > 0 ? (
                  userHistory.slice(-5).reverse().map((entry, index) => (
                    <div key={index} className="history-item">
                      <div className="history-icon">📝</div>
                      <div className="history-text">{entry}</div>
                    </div>
                  ))
                ) : (
                  <div className="no-history">No operations yet</div>
                )}
              </div>
            </div>
          </div>

          <div className="dashboard-right">
            <div className="tags-section glass-panel">
              <div className="section-header">
                <h2>Social Identity Tags</h2>
                <div className="search-box">
                  <input 
                    type="text" 
                    placeholder="Search tags..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <button 
                    onClick={loadData} 
                    className="refresh-btn" 
                    disabled={isRefreshing}
                  >
                    {isRefreshing ? "↻" : "↻"}
                  </button>
                </div>
              </div>
              
              <div className="tags-list">
                {filteredTags.length === 0 ? (
                  <div className="no-tags">
                    <p>No social tags found</p>
                    <button 
                      className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                      onClick={handleCreateClick}
                      title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
                    >
                      {!isConnected ? "Connect Wallet to Create" : "Create First Tag"}
                    </button>
                  </div>
                ) : filteredTags.map((tag, index) => (
                  <div 
                    className={`tag-item ${selectedTag?.id === tag.id ? "selected" : ""} ${tag.isVerified ? "verified" : ""}`} 
                    key={index}
                    onClick={() => setSelectedTag(tag)}
                  >
                    <div className="tag-header">
                      <div className="tag-name">{tag.name}</div>
                      <div className={`tag-status ${tag.isVerified ? "verified" : "unverified"}`}>
                        {tag.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                      </div>
                    </div>
                    <div className="tag-description">{tag.description}</div>
                    <div className="tag-meta">
                      <span>Weight: {tag.publicWeight}</span>
                      <span>Category: {tag.publicCategory}</span>
                      <span>{new Date(tag.timestamp * 1000).toLocaleDateString()}</span>
                    </div>
                    <div className="tag-creator">By: {tag.creator.substring(0, 6)}...{tag.creator.substring(38)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateTag 
          onSubmit={createTag} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingTag} 
          tagData={newTagData} 
          setTagData={setNewTagData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedTag && (
        <TagDetailModal 
          tag={selectedTag} 
          onClose={() => { 
            setSelectedTag(null); 
            setDecryptedData({ weight: null, category: null }); 
          }} 
          decryptedData={decryptedData} 
          setDecryptedData={setDecryptedData} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedTag.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateTag: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  tagData: any;
  setTagData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, tagData, setTagData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'weight' || name === 'category') {
      const intValue = value.replace(/[^\d]/g, '');
      setTagData({ ...tagData, [name]: intValue });
    } else {
      setTagData({ ...tagData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-tag-modal glass-panel">
        <div className="modal-header">
          <h2>New Encrypted Social Tag</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Tag weight will be encrypted with Zama FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Tag Name *</label>
            <input 
              type="text" 
              name="name" 
              value={tagData.name} 
              onChange={handleChange} 
              placeholder="Enter tag name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Description *</label>
            <textarea 
              name="description" 
              value={tagData.description} 
              onChange={handleChange} 
              placeholder="Enter description..." 
            />
          </div>
          
          <div className="form-group">
            <label>Weight (Integer only) *</label>
            <input 
              type="number" 
              name="weight" 
              value={tagData.weight} 
              onChange={handleChange} 
              placeholder="Enter weight..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          
          <div className="form-group">
            <label>Category (1-10) *</label>
            <input 
              type="number" 
              min="1" 
              max="10" 
              name="category" 
              value={tagData.category} 
              onChange={handleChange} 
              placeholder="Enter category..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !tagData.name || !tagData.description || !tagData.weight || !tagData.category} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting and Creating..." : "Create Tag"}
          </button>
        </div>
      </div>
    </div>
  );
};

const TagDetailModal: React.FC<{
  tag: SocialTag;
  onClose: () => void;
  decryptedData: { weight: number | null; category: number | null };
  setDecryptedData: (value: { weight: number | null; category: number | null }) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ tag, onClose, decryptedData, setDecryptedData, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedData.weight !== null) { 
      setDecryptedData({ weight: null, category: null }); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedData({ weight: decrypted, category: decrypted });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="tag-detail-modal glass-panel">
        <div className="modal-header">
          <h2>Social Tag Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="tag-info">
            <div className="info-item">
              <span>Tag Name:</span>
              <strong>{tag.name}</strong>
            </div>
            <div className="info-item">
              <span>Description:</span>
              <strong>{tag.description}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{tag.creator.substring(0, 6)}...{tag.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Date Created:</span>
              <strong>{new Date(tag.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Public Category:</span>
              <strong>{tag.publicCategory}/10</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Weight Data</h3>
            
            <div className="data-row">
              <div className="data-label">Tag Weight:</div>
              <div className="data-value">
                {tag.isVerified && tag.decryptedValue ? 
                  `${tag.decryptedValue} (On-chain Verified)` : 
                  decryptedData.weight !== null ? 
                  `${decryptedData.weight} (Locally Decrypted)` : 
                  "🔒 FHE Encrypted Integer"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(tag.isVerified || decryptedData.weight !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : tag.isVerified ? (
                    "✅ Verified"
                  ) : decryptedData.weight !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE 🔐 Self-Relaying Decryption</strong>
                <p>Data is encrypted on-chain. Click "Verify Decryption" to perform offline decryption and on-chain verification using FHE.checkSignatures.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet connection required for decryption</p>
                )}
                {isConnected && !isFhevmInitialized && (
                  <p className="fhe-warning">⚠️ FHEVM initialization in progress...</p>
                )}
              </div>
            </div>
          </div>
          
          {(tag.isVerified || decryptedData.weight !== null) && (
            <div className="analysis-section">
              <h3>Decrypted Data</h3>
              
              <div className="decrypted-values">
                <div className="value-item">
                  <span>Tag Weight:</span>
                  <strong>
                    {tag.isVerified ? 
                      `${tag.decryptedValue} (On-chain Verified)` : 
                      `${decryptedData.weight} (Locally Decrypted)`
                    }
                  </strong>
                  <span className={`data-badge ${tag.isVerified ? 'verified' : 'local'}`}>
                    {tag.isVerified ? 'On-chain Verified' : 'Local Decryption'}
                  </span>
                </div>
                <div className="value-item">
                  <span>Public Category:</span>
                  <strong>{tag.publicCategory}/10</strong>
                  <span className="data-badge public">Public Data</span>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!tag.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying on-chain..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;