import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-src';

interface SubscriptionData {
  id: string;
  name: string;
  encryptedValue: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
}

interface Statistics {
  totalSubscriptions: number;
  verifiedSubscriptions: number;
  totalValue: number;
  averageViewTime: number;
  topCategory: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [subscriptions, setSubscriptions] = useState<SubscriptionData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingSubscription, setCreatingSubscription] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newSubscriptionData, setNewSubscriptionData] = useState({ 
    name: "", 
    encryptedValue: "", 
    description: "" 
  });
  const [selectedSubscription, setSelectedSubscription] = useState<SubscriptionData | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [announcements, setAnnouncements] = useState([
    "System Update: FHE verification optimized",
    "New Content: Premium Series Available",
    "Maintenance scheduled for next week"
  ]);
  const [statistics, setStatistics] = useState<Statistics>({
    totalSubscriptions: 0,
    verifiedSubscriptions: 0,
    totalValue: 0,
    averageViewTime: 0,
    topCategory: "None"
  });

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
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

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setSubscriptions([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const subscriptionsList: SubscriptionData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          subscriptionsList.push({
            id: businessId,
            name: businessData.name,
            encryptedValue: businessId,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setSubscriptions(subscriptionsList);
      updateStatistics(subscriptionsList);
    } catch (e) {
      console.error('Failed to load data:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setSubscriptions([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateStatistics = (data: SubscriptionData[]) => {
    const verified = data.filter(s => s.isVerified).length;
    const totalValue = data.reduce((sum, s) => sum + s.publicValue1, 0);
    setStatistics({
      totalSubscriptions: data.length,
      verifiedSubscriptions: verified,
      totalValue: totalValue,
      averageViewTime: data.length > 0 ? Math.round(totalValue / data.length) : 0,
      topCategory: data.length > 0 ? "Premium" : "None"
    });
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect wallet" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing..." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createSubscription = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingSubscription(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating subscription..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Contract not found");
      
      const subscriptionValue = parseInt(newSubscriptionData.encryptedValue) || 0;
      const businessId = `subscription-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, subscriptionValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newSubscriptionData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        1,
        0,
        newSubscriptionData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Confirming..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Subscription created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewSubscriptionData({ name: "", encryptedValue: "", description: "" });
      addToHistory(`Created subscription: ${newSubscriptionData.name}`);
    } catch (e: any) {
      const errorMessage = e.message?.includes("rejected") 
        ? "Transaction rejected" 
        : "Creation failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingSubscription(false); 
    }
  };

  const handleDecryptClick = async (subscriptionId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(subscriptionId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        addToHistory(`Verified subscription: ${businessData.name}`);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addToHistory(`Decrypted subscription: ${businessData.name}`);
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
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
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "System is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
        addToHistory("Checked system availability");
      }
    } catch (e) {
      console.error('Check failed:', e);
    }
  };

  const addToHistory = (action: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setUserHistory(prev => [`${timestamp}: ${action}`, ...prev.slice(0, 9)]);
  };

  const filteredSubscriptions = subscriptions.filter(sub => 
    sub.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sub.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading encrypted content...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-section">
          <h1>SubFhe_Gate</h1>
          <p>Confidential Subscription Manager</p>
        </div>
        
        <div className="header-controls">
          <div className="search-bar">
            <input
              type="text"
              placeholder="Search subscriptions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <button className="search-btn">🔍</button>
          </div>
          
          <button 
            onClick={handleCheckAvailable} 
            className="status-btn"
          >
            Check Status
          </button>
          
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
          >
            + New Subscription
          </button>
          
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content">
        <aside className="sidebar">
          <div className="stats-panel glass-panel">
            <h3>📊 Statistics</h3>
            <div className="stat-item">
              <span>Total Subscriptions</span>
              <span className="stat-value">{statistics.totalSubscriptions}</span>
            </div>
            <div className="stat-item">
              <span>Verified</span>
              <span className="stat-value">{statistics.verifiedSubscriptions}</span>
            </div>
            <div className="stat-item">
              <span>Total Value</span>
              <span className="stat-value">{statistics.totalValue}</span>
            </div>
            <div className="stat-item">
              <span>Avg View Time</span>
              <span className="stat-value">{statistics.averageViewTime}h</span>
            </div>
            <div className="stat-item">
              <span>Top Category</span>
              <span className="stat-value">{statistics.topCategory}</span>
            </div>
          </div>
          
          <div className="announcements-panel glass-panel">
            <h3>📢 Announcements</h3>
            {announcements.map((announcement, index) => (
              <div key={index} className="announcement-item">
                {announcement}
              </div>
            ))}
          </div>
          
          <div className="history-panel glass-panel">
            <h3>📜 Recent Activity</h3>
            {userHistory.length === 0 ? (
              <p className="empty-history">No activity yet</p>
            ) : (
              userHistory.map((item, index) => (
                <div key={index} className="history-item">
                  {item}
                </div>
              ))
            )}
          </div>
        </aside>
        
        <main className="content-grid">
          <div className="content-header">
            <h2>Confidential Subscriptions</h2>
            <button 
              onClick={loadData} 
              className="refresh-btn" 
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "🔄"}
            </button>
          </div>
          
          {!isConnected && (
            <div className="connection-banner glass-panel">
              <div className="banner-content">
                <span className="banner-icon">🔐</span>
                <div className="banner-text">
                  Connect wallet to encrypt/decrypt confidential subscriptions
                </div>
              </div>
            </div>
          )}
          
          <div className="grid-container">
            {filteredSubscriptions.length === 0 ? (
              <div className="empty-grid glass-panel">
                <p>No subscriptions found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                >
                  {!isConnected ? "Connect to Create" : "Create First"}
                </button>
              </div>
            ) : (
              filteredSubscriptions.map((subscription, index) => (
                <div 
                  className="grid-item glass-panel"
                  key={index}
                  onClick={() => setSelectedSubscription(subscription)}
                >
                  <div className="item-header">
                    <div className="item-title">{subscription.name}</div>
                    <div className={`item-status ${subscription.isVerified ? 'verified' : 'encrypted'}`}>
                      {subscription.isVerified ? '✅ Verified' : '🔐 Encrypted'}
                    </div>
                  </div>
                  
                  <div className="item-description">
                    {subscription.description}
                  </div>
                  
                  <div className="item-footer">
                    <div className="item-meta">
                      <span>Creator: {subscription.creator.substring(0, 6)}...{subscription.creator.substring(38)}</span>
                      <span>Value: {subscription.publicValue1}</span>
                    </div>
                    
                    {!subscription.isVerified ? (
                      <button 
                        className={`decrypt-btn ${!isConnected ? 'disabled' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDecryptClick(subscription.id);
                        }}
                        disabled={!isConnected || isDecrypting}
                      >
                        {isDecrypting ? "Decrypting..." : "🔓 Verify"}
                      </button>
                    ) : (
                      <div className="decrypted-value">
                        Decrypted: {subscription.decryptedValue}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </main>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal glass-panel">
            <div className="modal-header">
              <h2>New Subscription</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>🔐 FHE Encryption</strong>
                <p>Subscription value will be encrypted with FHE</p>
              </div>
              
              <div className="form-group">
                <label>Subscription Name *</label>
                <input 
                  type="text" 
                  value={newSubscriptionData.name} 
                  onChange={(e) => setNewSubscriptionData({...newSubscriptionData, name: e.target.value})} 
                  placeholder="Enter name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Encrypted Value (Integer) *</label>
                <input 
                  type="number" 
                  value={newSubscriptionData.encryptedValue} 
                  onChange={(e) => setNewSubscriptionData({...newSubscriptionData, encryptedValue: e.target.value})} 
                  placeholder="Enter value..." 
                  step="1"
                  min="0"
                />
                <div className="input-hint">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Description *</label>
                <textarea 
                  value={newSubscriptionData.description} 
                  onChange={(e) => setNewSubscriptionData({...newSubscriptionData, description: e.target.value})} 
                  placeholder="Enter description..." 
                  rows={3}
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createSubscription} 
                disabled={creatingSubscription || isEncrypting || !newSubscriptionData.name || !newSubscriptionData.encryptedValue || !newSubscriptionData.description} 
                className="submit-btn"
              >
                {creatingSubscription || isEncrypting ? "Creating..." : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedSubscription && (
        <div className="modal-overlay">
          <div className="detail-modal glass-panel">
            <div className="modal-header">
              <h2>Subscription Details</h2>
              <button onClick={() => setSelectedSubscription(null)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Name:</span>
                  <strong>{selectedSubscription.name}</strong>
                </div>
                <div className="detail-item">
                  <span>Creator:</span>
                  <strong>{selectedSubscription.creator.substring(0, 6)}...{selectedSubscription.creator.substring(38)}</strong>
                </div>
                <div className="detail-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedSubscription.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="detail-item">
                  <span>Public Value:</span>
                  <strong>{selectedSubscription.publicValue1}</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Data</h3>
                <div className="encryption-status">
                  <div className="status-label">Status:</div>
                  <div className={`status-value ${selectedSubscription.isVerified ? 'verified' : 'encrypted'}`}>
                    {selectedSubscription.isVerified ? 
                      `Verified: ${selectedSubscription.decryptedValue}` : 
                      '🔐 FHE Encrypted'
                    }
                  </div>
                  
                  {!isConnected ? (
                    <button className="verify-btn disabled">Connect to Verify</button>
                  ) : !isInitialized ? (
                    <button className="verify-btn disabled">Initializing...</button>
                  ) : (
                    <button 
                      className={`verify-btn ${selectedSubscription.isVerified ? 'verified' : ''}`}
                      onClick={() => handleDecryptClick(selectedSubscription.id)}
                      disabled={isDecrypting}
                    >
                      {isDecrypting ? "Verifying..." : selectedSubscription.isVerified ? "✅ Verified" : "🔓 Verify"}
                    </button>
                  )}
                </div>
                
                <div className="fhe-info">
                  <div className="fhe-icon">🔐</div>
                  <div>
                    <strong>FHE Confidentiality</strong>
                    <p>Data encrypted on-chain. Verify to decrypt and validate proof with FHE.checkSignatures</p>
                  </div>
                </div>
              </div>
              
              <div className="description-section">
                <h3>Description</h3>
                <p>{selectedSubscription.description}</p>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedSubscription(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content glass-panel">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <div className="fhe-banner glass-panel">
        <div className="banner-content">
          <div className="fhe-step">
            <div className="step-number">1</div>
            <div className="step-text">Encrypt Integer with FHE</div>
          </div>
          <div className="separator">→</div>
          <div className="fhe-step">
            <div className="step-number">2</div>
            <div className="step-text">Store on Blockchain</div>
          </div>
          <div className="separator">→</div>
          <div className="fhe-step">
            <div className="step-number">3</div>
            <div className="step-text">Offline Decryption</div>
          </div>
          <div className="separator">→</div>
          <div className="fhe-step">
            <div className="step-number">4</div>
            <div className="step-text">On-chain Verification</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;