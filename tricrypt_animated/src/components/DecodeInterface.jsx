import React, { useState, useEffect, useCallback } from 'react';
import { Unlock, Download, Loader2, Upload, Image, X, CheckCircle, AlertCircle } from 'lucide-react';
import { decodeStego } from '../stego.js';
import { readFileAsArrayBuffer, loadImage, triggerDownload } from '../helpers.js';

export default function DecodeInterface() {
  const [encoded, setEncoded] = useState(null);
  const [encodedPreview, setEncodedPreview] = useState(null);
  const [password, setPassword] = useState('');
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
    const encodedURL = URL.createObjectURL(encoded);

    try {
      // Load encoded image into canvas
      const img = await loadImage(encodedURL);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      // Decode the secret from the image (LSB + crypto)
      const { secretData, filename } = await decodeStego(imageData, password);

      // Create download blob
      const blob = new Blob([secretData]);
      setResult({ success: true, blob, filename });
      setEncoded(null); setPassword('');
      if (encodedPreview) { URL.revokeObjectURL(encodedPreview); setEncodedPreview(null); }
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      URL.revokeObjectURL(encodedURL);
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
          <input type="password" placeholder="Encryption password" value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
      </div>
      <button type="submit" className="btn" disabled={loading || !encoded || !password}>
        {loading ? <><Loader2 size={18} className="spin" /><span>Decrypting & Decoding...</span></> : <><Unlock size={18} />Decode & Decrypt</>}
      </button>
      {result && (
        <div className={`res ${result.success ? 'ok' : 'fail'}`}>
          {result.success ? (
            <><CheckCircle size={22} />
              <div><strong>Complete</strong><p>Secret file extracted offline</p></div>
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
