import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Lock, Download, Loader2, Upload, FileText, Image,
  X, CheckCircle, AlertCircle, HardDrive
} from 'lucide-react';
import { encodeStego } from '../stego.js';
import { readFileAsArrayBuffer, loadImage, triggerDownload, fmtBytes } from '../helpers.js';

const OVERHEAD = 152; // bytes: salt(16) + len(8) + nonce(12) + fn(68) + cover_hash(32) + GCM_tag(16)

export default function EncodeInterface() {
  const [cover, setCover] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [coverDims, setCoverDims] = useState(null);
  const [secret, setSecret] = useState(null);
  const [secretName, setSecretName] = useState('');
  const [secretBytes, setSecretBytes] = useState(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [isDragging, setIsDragging] = useState({ cover: false, secret: false });

  useEffect(() => () => { if (coverPreview) URL.revokeObjectURL(coverPreview); }, [coverPreview]);

  const latestCoverRef = useRef(null);

  const calcCapacity = useCallback(async (file) => {
    if (!file) { setCoverDims(null); return; }
    latestCoverRef.current = file;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      if (latestCoverRef.current !== file) return;
      const bits = img.naturalWidth * img.naturalHeight * 3;
      const available = Math.max(0, Math.floor(bits / 8) - OVERHEAD);
      setCoverDims({ width: img.naturalWidth, height: img.naturalHeight, available });
    } catch {
      if (latestCoverRef.current === file) setCoverDims(null);
    } finally {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => { calcCapacity(cover); }, [cover, calcCapacity]);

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
      readFileAsArrayBuffer(file).then(setSecretBytes);
    }
  }, [coverPreview]);

  const handleDrop = useCallback((e, type) => {
    e.preventDefault();
    setIsDragging(prev => ({ ...prev, [type]: false }));
    if (e.dataTransfer.files[0]) handleFileSelect(type, e.dataTransfer.files[0]);
  }, [handleFileSelect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!cover || !secret || !secretBytes || !password) return;
    setLoading(true);
    setResult(null);
    const coverURL = URL.createObjectURL(cover);

    try {
      // Read cover file as raw bytes (needed for SHA-256 hash)
      const coverBytes = await readFileAsArrayBuffer(cover);

      // Load image into an offscreen canvas
      const img = await loadImage(coverURL);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      // Encode the secret into the image (crypto + LSB)
      const modified = await encodeStego(imageData, coverBytes, secretBytes, secretName, password);

      // Write modified pixels back to canvas and export as PNG blob
      ctx.putImageData(modified, 0, 0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to export image. The canvas may be empty or corrupted.');

      const outName = `encoded_${secretName.replace(/\.[^/.]+$/, '')}.png`;
      setResult({ success: true, blob, filename: outName });
      setCover(null); setSecret(null); setSecretName(''); setSecretBytes(null); setPassword('');
      setCoverDims(null);
      if (coverPreview) { URL.revokeObjectURL(coverPreview); setCoverPreview(null); }
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      URL.revokeObjectURL(coverURL);
      setLoading(false);
    }
  };

  const secretTooBig = coverDims && secretBytes && secretBytes.length > coverDims.available;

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
              <button type="button" className="rm" onClick={() => { setCover(null); setCoverPreview(null); setCoverDims(null); }}><X size={14} /></button>
              <span>{cover.name}</span>
            </div>
          ) : (
            <><Upload size={28} /><p>Drop cover image here</p><small>PNG, JPG, BMP, GIF, WebP, TIFF</small></>
          )}
          <input type="file" accept="image/*" onChange={(e) => handleFileSelect('cover', e.target.files[0])} />
        </div>

        {coverDims && (
          <div className={`cap ${secretTooBig ? 'cap-warn' : ''}`}>
            <HardDrive size={13} />
            <span>Capacity: <strong>{fmtBytes(coverDims.available)}</strong></span>
            <span className="cap-dim">({coverDims.width}x{coverDims.height})</span>
            {secretBytes && (
              <span className="cap-used">
                {'·'} Secret: <strong>{fmtBytes(secretBytes.length)}</strong>
                {!secretTooBig && <span className="cap-pct"> ({coverDims.available > 0 ? (secretBytes.length / coverDims.available * 100).toFixed(1) : 0}%)</span>}
              </span>
            )}
          </div>
        )}

        {secretTooBig && (
          <div className="cap cap-error">
            <AlertCircle size={13} />
            <span>Secret too large by <strong>{fmtBytes(secretBytes.length - coverDims.available)}</strong>. Choose a larger cover or smaller file.</span>
          </div>
        )}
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
              <button type="button" className="rm sm" onClick={() => { setSecret(null); setSecretName(''); setSecretBytes(null); }}><X size={12} /></button>
            </div>
          ) : (
            <><Upload size={22} /><p>Drop any file to hide</p></>
          )}
          <input type="file" onChange={(e) => handleFileSelect('secret', e.target.files[0])} />
        </div>
      </div>

      <div className="field">
        <label><Lock size={16} />Password</label>
        <div className="iw">
          <input type="password" placeholder="Encryption password" value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
      </div>

      <button type="submit" className="btn" disabled={loading || !cover || !secret || !password || secretTooBig}>
        {loading ? <><Loader2 size={18} className="spin" /><span>Encrypting & Encoding...</span></> : <><Lock size={18} />Encode & Encrypt</>}
      </button>

      {result && (
        <div className={`res ${result.success ? 'ok' : 'fail'}`}>
          {result.success ? (
            <><CheckCircle size={22} />
              <div><strong>Complete</strong><p>Secret hidden and encrypted offline</p></div>
              <button type="button" className="dl" onClick={() => triggerDownload(result.blob, result.filename)}><Download size={16} />Download</button></>
          ) : (
            <><AlertCircle size={22} />
              <div><strong>Failed</strong><p>{result.error}</p></div></>
          )}
        </div>
      )}
    </form>
  );
}
