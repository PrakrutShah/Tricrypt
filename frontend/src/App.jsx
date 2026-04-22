import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Unlock, Download, ShieldCheck, Loader2, Upload, FileText, Image, X, CheckCircle, AlertCircle } from 'lucide-react';

const API_URL = 'http://localhost:5000/api';

function App() {
  const [activeTab, setActiveTab] = useState('encode');

  return (
    <div className="app">
      <div className="background">
        <div className="gradient-orb orb-1"></div>
        <div className="gradient-orb orb-2"></div>
        <div className="gradient-orb orb-3"></div>
      </div>

      <main className="main-container">
        <header className="header">
          <div className="logo-container">
            <div className="logo-icon">
              <ShieldCheck size={32} />
            </div>
            <div className="logo-text">
              <h1>TriCrypt</h1>
              <span className="tagline">Secure Image Steganography</span>
            </div>
          </div>
          <p className="description">
            Hide any file inside an image using LSB steganography with AES-128 encryption.
            Supports PNG, JPG, BMP, GIF, WebP, and TIFF formats.
          </p>
        </header>

        <div className="tab-container">
          <button
            className={`tab ${activeTab === 'encode' ? 'active' : ''}`}
            onClick={() => setActiveTab('encode')}
          >
            <Lock size={18} />
            <span>Encode</span>
          </button>
          <button
            className={`tab ${activeTab === 'decode' ? 'active' : ''}`}
            onClick={() => setActiveTab('decode')}
          >
            <Unlock size={18} />
            <span>Decode</span>
          </button>
        </div>

        <div className="content-card">
          {activeTab === 'encode' ? <EncodeInterface /> : <DecodeInterface />}
        </div>

        <footer className="footer">
          <span>Powered by Fernet Encryption</span>
          <span className="separator">•</span>
          <span>LSB Steganography</span>
        </footer>
      </main>
    </div>
  );
}

function EncodeInterface() {
  const [cover, setCover] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [secret, setSecret] = useState(null);
  const [secretName, setSecretName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [isDragging, setIsDragging] = useState({ cover: false, secret: false });

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  const handleFileSelect = useCallback((type, file) => {
    if (!file) return;
    if (type === 'cover') {
      setCover(file);
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      const url = URL.createObjectURL(file);
      setCoverPreview(url);
      setResult(null);
    } else {
      setSecret(file);
      setSecretName(file.name);
      setResult(null);
    }
  }, [coverPreview]);

  const handleDrop = useCallback((e, type) => {
    e.preventDefault();
    setIsDragging(prev => ({ ...prev, [type]: false }));
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(type, file);
  }, [handleFileSelect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!cover || !secret || !password) {
      return;
    }

    if (password !== confirmPassword) {
      return;
    }

    if (password.length < 4) {
      return;
    }

    setLoading(true);
    setResult(null);

    const formData = new FormData();
    formData.append('cover', cover);
    formData.append('secret', secret);
    formData.append('password', password);

    try {
      const response = await fetch(`${API_URL}/encode`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(err.error || 'Encoding failed');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setResult({ success: true, url, filename: `encoded_${cover.name}` });
      setCover(null);
      setSecret(null);
      setSecretName('');
      setPassword('');
      setConfirmPassword('');
      if (coverPreview) {
        URL.revokeObjectURL(coverPreview);
        setCoverPreview(null);
      }
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  const passwordMatch = password === confirmPassword || confirmPassword === '';
  const passwordsValid = password.length >= 4;

  return (
    <form onSubmit={handleSubmit} className="interface-form">
      <div className="section-title">
        <Image size={20} />
        <span>Cover Image</span>
      </div>
      <div
        className={`dropzone ${isDragging.cover ? 'dragging' : ''} ${cover ? 'has-file' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(prev => ({ ...prev, cover: true })); }}
        onDragLeave={() => setIsDragging(prev => ({ ...prev, cover: false }))}
        onDrop={(e) => handleDrop(e, 'cover')}
      >
        {coverPreview ? (
          <div className="preview-container">
            <img src={coverPreview} alt="Cover preview" className="image-preview" />
            <button type="button" className="remove-btn" onClick={() => { setCover(null); setCoverPreview(null); }}>
              <X size={16} />
            </button>
            <span className="filename">{cover.name}</span>
          </div>
        ) : (
          <>
            <Upload size={32} className="dropzone-icon" />
            <p className="dropzone-text">Drop cover image here</p>
            <span className="dropzone-hint">PNG, JPG, BMP, GIF, WebP, TIFF</span>
          </>
        )}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => handleFileSelect('cover', e.target.files[0])}
          className="file-input"
        />
      </div>

      <div className="section-title">
        <FileText size={20} />
        <span>Secret File</span>
      </div>
      <div
        className={`dropzone small ${isDragging.secret ? 'dragging' : ''} ${secret ? 'has-file' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(prev => ({ ...prev, secret: true })); }}
        onDragLeave={() => setIsDragging(prev => ({ ...prev, secret: false }))}
        onDrop={(e) => handleDrop(e, 'secret')}
      >
        {secret ? (
          <div className="file-info">
            <FileText size={20} />
            <span className="filename">{secretName}</span>
            <span className="file-size">{(secret.size / 1024).toFixed(1)} KB</span>
            <button type="button" className="remove-btn small" onClick={() => { setSecret(null); setSecretName(''); }}>
              <X size={14} />
            </button>
          </div>
        ) : (
          <>
            <Upload size={24} className="dropzone-icon" />
            <p className="dropzone-text">Drop any file to hide</p>
          </>
        )}
        <input
          type="file"
          onChange={(e) => handleFileSelect('secret', e.target.files[0])}
          className="file-input"
        />
      </div>

      <div className="section-title">
        <Lock size={20} />
        <span>Encryption Password</span>
      </div>
      <div className="password-group">
        <div className="input-wrapper">
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter password (min 4 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`input ${password && !passwordsValid ? 'error' : ''}`}
          />
          <button type="button" className="toggle-password" onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        <div className="input-wrapper">
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Confirm password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={`input ${confirmPassword && !passwordMatch ? 'error' : ''}`}
          />
        </div>
        {confirmPassword && !passwordMatch && (
          <span className="field-error">Passwords do not match</span>
        )}
        {password && password.length < 4 && (
          <span className="field-error">Password must be at least 4 characters</span>
        )}
      </div>

      <button type="submit" className="submit-btn primary" disabled={loading || !cover || !secret || !passwordsValid || !passwordMatch}>
        {loading ? (
          <>
            <Loader2 size={20} className="spin" />
            <span>Encoding...</span>
          </>
        ) : (
          <>
            <Lock size={20} />
            <span>Encode & Encrypt</span>
          </>
        )}
      </button>

      {result && (
        <div className={`result-box ${result.success ? 'success' : 'error'}`}>
          {result.success ? (
            <>
              <CheckCircle size={24} />
              <div className="result-content">
                <span className="result-title">Encoding Complete</span>
                <span className="result-subtitle">Your secret has been hidden and encrypted</span>
              </div>
              <a href={result.url} download={result.filename} className="download-btn">
                <Download size={18} />
                <span>Download</span>
              </a>
            </>
          ) : (
            <>
              <AlertCircle size={24} />
              <div className="result-content">
                <span className="result-title">Encoding Failed</span>
                <span className="result-subtitle">{result.error}</span>
              </div>
            </>
          )}
        </div>
      )}
    </form>
  );
}

function DecodeInterface() {
  const [encoded, setEncoded] = useState(null);
  const [encodedPreview, setEncodedPreview] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (encodedPreview) URL.revokeObjectURL(encodedPreview);
    };
  }, [encodedPreview]);

  const handleFileSelect = useCallback((file) => {
    if (!file) return;
    setEncoded(file);
    if (encodedPreview) URL.revokeObjectURL(encodedPreview);
    const url = URL.createObjectURL(file);
    setEncodedPreview(url);
    setResult(null);
  }, [encodedPreview]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }, [handleFileSelect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!encoded || !password) return;

    setLoading(true);
    setResult(null);

    const formData = new FormData();
    formData.append('encoded', encoded);
    formData.append('password', password);

    try {
      const response = await fetch(`${API_URL}/decode`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(err.error || 'Decoding failed');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const filename = response.headers.get('X-Filename') || 'decoded_secret.png';
      setResult({ success: true, url, filename });
      setEncoded(null);
      setPassword('');
      if (encodedPreview) {
        URL.revokeObjectURL(encodedPreview);
        setEncodedPreview(null);
      }
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="interface-form">
      <div className="section-title">
        <Image size={20} />
        <span>Encoded Image</span>
      </div>
      <div
        className={`dropzone ${isDragging ? 'dragging' : ''} ${encoded ? 'has-file' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {encodedPreview ? (
          <div className="preview-container">
            <img src={encodedPreview} alt="Encoded preview" className="image-preview" />
            <button type="button" className="remove-btn" onClick={() => { setEncoded(null); setEncodedPreview(null); }}>
              <X size={16} />
            </button>
            <span className="filename">{encoded.name}</span>
          </div>
        ) : (
          <>
            <Upload size={32} className="dropzone-icon" />
            <p className="dropzone-text">Drop encoded image here</p>
            <span className="dropzone-hint">PNG, JPG, BMP, GIF, WebP, TIFF</span>
          </>
        )}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => handleFileSelect(e.target.files[0])}
          className="file-input"
        />
      </div>

      <div className="section-title">
        <Unlock size={20} />
        <span>Decryption Password</span>
      </div>
      <div className="password-group single">
        <div className="input-wrapper">
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter the encryption password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
          />
          <button type="button" className="toggle-password" onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      <button type="submit" className="submit-btn secondary" disabled={loading || !encoded || !password}>
        {loading ? (
          <>
            <Loader2 size={20} className="spin" />
            <span>Decoding...</span>
          </>
        ) : (
          <>
            <Unlock size={20} />
            <span>Decode & Decrypt</span>
          </>
        )}
      </button>

      {result && (
        <div className={`result-box ${result.success ? 'success' : 'error'}`}>
          {result.success ? (
            <>
              <CheckCircle size={24} />
              <div className="result-content">
                <span className="result-title">Decoding Complete</span>
                <span className="result-subtitle">Secret file has been extracted</span>
              </div>
              <a href={result.url} download={result.filename || 'decoded_secret.png'} className="download-btn">
                <Download size={18} />
                <span>Download</span>
              </a>
            </>
          ) : (
            <>
              <AlertCircle size={24} />
              <div className="result-content">
                <span className="result-title">Decoding Failed</span>
                <span className="result-subtitle">{result.error}</span>
              </div>
            </>
          )}
        </div>
      )}
    </form>
  );
}

export default App;
