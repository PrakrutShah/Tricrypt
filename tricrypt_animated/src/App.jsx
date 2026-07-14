import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Unlock, Download, ShieldCheck, Loader2, Upload, FileText, Image, X, CheckCircle, AlertCircle, Eye, EyeOff } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const AUTH_TOKEN = import.meta.env.VITE_AUTH_TOKEN || '';

function isStrongPassword(pw) {
  const reasons = [];
  if (pw.length < 8) reasons.push('at least 8 characters');
  if (!/[A-Z]/.test(pw)) reasons.push('an uppercase letter');
  if (!/[a-z]/.test(pw)) reasons.push('a lowercase letter');
  if (!/[0-9]/.test(pw)) reasons.push('a digit');
  return reasons;
}

async function sha256(msg) {
  const enc = new TextEncoder().encode(msg);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function authHeaders() {
  if (!AUTH_TOKEN) return {};
  return { 'Authorization': `Bearer ${AUTH_TOKEN}` };
}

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
        <footer className="footer">Argon2id + AES-256-GCM &middot; Randomized LSB Steganography</footer>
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

  useEffect(() => () => { if (coverPreview) URL.revokeObjectURL(coverPreview); }, [coverPreview]);

  const handleFileSelect = useCallback((type, file) => {
    if (!file) return;
    setResult(null);
    if (type === 'cover') {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setCover(file);
      setCoverPreview(URL.createObjectURL(file));
    } else {
      setSecret(file);
      setSecretName(file.name);
    }
  }, [coverPreview]);

  const handleDrop = useCallback((e, type) => {
    e.preventDefault();
    setIsDragging(prev => ({ ...prev, [type]: false }));
    if (e.dataTransfer.files[0]) handleFileSelect(type, e.dataTransfer.files[0]);
  }, [handleFileSelect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const pwReasons = isStrongPassword(password);
    if (!cover || !secret || !password || password !== confirmPassword || pwReasons.length) return;
    setLoading(true);
    setResult(null);

    const hashedPassword = await sha256(password);
    const formData = new FormData();
    formData.append('cover', cover);
    formData.append('secret', secret);
    formData.append('password', hashedPassword);

    const headers = authHeaders();
    const opts = { method: 'POST', body: formData };
    if (Object.keys(headers).length) opts.headers = headers;
    try {
      const response = await fetch(`${API_URL}/encode`, opts);
      if (!response.ok) throw new Error((await response.json().catch(() => ({ error: 'Encoding failed' }))).error);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const filename = response.headers.get('X-Filename') || 'encoded_image.png';
      setResult({ success: true, url, filename });
      setCover(null); setSecret(null); setSecretName(''); setPassword(''); setConfirmPassword('');
      if (coverPreview) { URL.revokeObjectURL(coverPreview); setCoverPreview(null); }
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  const pwReasons = isStrongPassword(password);
  const passwordsValid = pwReasons.length === 0;
  const passwordMatch = password === confirmPassword || confirmPassword === '';

  return (
    <form onSubmit={handleSubmit} className="form">
      <div className="field">
        <label><Image size={16} />Cover Image</label>
        <div className={`dropzone ${isDragging.cover ? 'drag' : ''} ${cover ? 'has' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(prev => ({ ...prev, cover: true })); }}
          onDragLeave={() => setIsDragging(prev => ({ ...prev, cover: false }))}
          onDrop={(e) => handleDrop(e, 'cover')}>
          {coverPreview ? (
            <div className="preview">
              <img src={coverPreview} alt="" />
              <button type="button" className="rm" onClick={() => { setCover(null); setCoverPreview(null); }}><X size={14} /></button>
              <span>{cover.name}</span>
            </div>
          ) : (
            <><Upload size={28} /><p>Drop cover image here</p><small>PNG, JPG, BMP, GIF, WebP, TIFF</small></>
          )}
          <input type="file" accept="image/*" onChange={(e) => handleFileSelect('cover', e.target.files[0])} />
        </div>
      </div>

      <div className="field">
        <label><FileText size={16} />Secret File</label>
        <div className={`dropzone sm ${isDragging.secret ? 'drag' : ''} ${secret ? 'has' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(prev => ({ ...prev, secret: true })); }}
          onDragLeave={() => setIsDragging(prev => ({ ...prev, secret: false }))}
          onDrop={(e) => handleDrop(e, 'secret')}>
          {secret ? (
            <div className="fInfo">
              <FileText size={18} /><span>{secretName}</span>
              <button type="button" className="rm sm" onClick={() => { setSecret(null); setSecretName(''); }}><X size={12} /></button>
            </div>
          ) : (
            <><Upload size={22} /><p>Drop any file to hide</p></>
          )}
          <input type="file" onChange={(e) => handleFileSelect('secret', e.target.files[0])} />
        </div>
      </div>

      <div className="field">
        <label><Lock size={16} />Password</label>
        <div className="pwGroup">
          <div className="iw">
            <input type={showPassword ? 'text' : 'password'} placeholder="Password (min 8 chars)" value={password}
              onChange={(e) => setPassword(e.target.value)} className={password && !passwordsValid ? 'err' : ''} />
            <button type="button" className="tp" onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <div className="iw">
            <input type={showPassword ? 'text' : 'password'} placeholder="Confirm password" value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)} className={confirmPassword && !passwordMatch ? 'err' : ''} />
          </div>
          {confirmPassword && !passwordMatch && <span className="fe">Passwords do not match</span>}
          {password && pwReasons.length > 0 && <span className="fe">Include {pwReasons.join(', ')}</span>}
        </div>
      </div>

      <button type="submit" className="btn" disabled={loading || !cover || !secret || !passwordsValid || !passwordMatch}>
        {loading ? <><Loader2 size={18} className="spin" /><span>Working...</span></> : <><Lock size={18} />Encode & Encrypt</>}
      </button>

      {result && (
        <div className={`res ${result.success ? 'ok' : 'fail'}`}>
          {result.success ? (
            <><CheckCircle size={22} />
              <div><strong>Complete</strong><p>Secret hidden and encrypted</p></div>
              <a href={result.url} download={result.filename} className="dl"><Download size={16} />Download</a></>
          ) : (
            <><AlertCircle size={22} />
              <div><strong>Failed</strong><p>{result.error}</p></div></>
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

  useEffect(() => () => { if (encodedPreview) URL.revokeObjectURL(encodedPreview); }, [encodedPreview]);

  const handleFileSelect = useCallback((file) => {
    if (!file) return;
    if (encodedPreview) URL.revokeObjectURL(encodedPreview);
    setEncoded(file); setEncodedPreview(URL.createObjectURL(file)); setResult(null);
  }, [encodedPreview]);

  const handleDrop = useCallback((e) => {
    e.preventDefault(); setIsDragging(false);
    if (e.dataTransfer.files[0]) handleFileSelect(e.dataTransfer.files[0]);
  }, [handleFileSelect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!encoded || !password) return;
    setLoading(true); setResult(null);

    const hashedPassword = await sha256(password);
    const formData = new FormData();
    formData.append('encoded', encoded);
    formData.append('password', hashedPassword);

    const headers = authHeaders();
    const opts = { method: 'POST', body: formData };
    if (Object.keys(headers).length) opts.headers = headers;
    try {
      const response = await fetch(`${API_URL}/decode`, opts);
      if (!response.ok) throw new Error((await response.json().catch(() => ({ error: 'Decoding failed' }))).error);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const filename = response.headers.get('X-Filename') || 'decoded_secret';
      setResult({ success: true, url, filename });
      setEncoded(null); setPassword('');
      if (encodedPreview) { URL.revokeObjectURL(encodedPreview); setEncodedPreview(null); }
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form">
      <div className="field">
        <label><Image size={16} />Encoded Image</label>
        <div className={`dropzone ${isDragging ? 'drag' : ''} ${encoded ? 'has' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)} onDrop={handleDrop}>
          {encodedPreview ? (
            <div className="preview">
              <img src={encodedPreview} alt="" />
              <button type="button" className="rm" onClick={() => { setEncoded(null); setEncodedPreview(null); }}><X size={14} /></button>
              <span>{encoded.name}</span>
            </div>
          ) : (
            <><Upload size={28} /><p>Drop encoded image here</p><small>PNG, JPG, BMP, GIF, WebP, TIFF</small></>
          )}
          <input type="file" accept="image/*" onChange={(e) => handleFileSelect(e.target.files[0])} />
        </div>
      </div>
      <div className="field">
        <label><Unlock size={16} />Password</label>
        <div className="iw">
          <input type={showPassword ? 'text' : 'password'} placeholder="Encryption password" value={password}
            onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="tp" onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </div>
      <button type="submit" className="btn" disabled={loading || !encoded || !password}>
        {loading ? <><Loader2 size={18} className="spin" /><span>Working...</span></> : <><Unlock size={18} />Decode & Decrypt</>}
      </button>
      {result && (
        <div className={`res ${result.success ? 'ok' : 'fail'}`}>
          {result.success ? (
            <><CheckCircle size={22} />
              <div><strong>Complete</strong><p>Secret file extracted</p></div>
              <a href={result.url} download={result.filename} className="dl"><Download size={16} />Download</a></>
          ) : (
            <><AlertCircle size={22} />
              <div><strong>Failed</strong><p>{result.error}</p></div></>
          )}
        </div>
      )}
    </form>
  );
}

export default App;
