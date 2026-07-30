import React, { useState } from 'react';
import { Lock, Unlock, ShieldCheck } from 'lucide-react';
import EncodeInterface from './components/EncodeInterface.jsx';
import DecodeInterface from './components/DecodeInterface.jsx';

function App() {
  const [activeTab, setActiveTab] = useState('encode');

  return (
    <div className="app">
      <main className="main-container">
        <header className="header">
          <div className="logo">
            <div className="logo-icon"><ShieldCheck size={28} /></div>
            <h1>TriCrypt</h1>
          </div>
          <p className="desc">Hide any file inside an image using LSB steganography with Argon2id + AES-256-GCM encryption.</p>
        </header>
        <div className="tabs">
          <button className={`tab ${activeTab === 'encode' ? 'active' : ''}`} onClick={() => setActiveTab('encode')}><Lock size={16} />Encode</button>
          <button className={`tab ${activeTab === 'decode' ? 'active' : ''}`} onClick={() => setActiveTab('decode')}><Unlock size={16} />Decode</button>
        </div>
        <div className="card">
          {activeTab === 'encode' ? <EncodeInterface /> : <DecodeInterface />}
        </div>
        <footer className="footer">Argon2id + AES-256-GCM {'·'} Fully Offline {'·'} LSB Steganography</footer>
      </main>
    </div>
  );
}

export default App;
