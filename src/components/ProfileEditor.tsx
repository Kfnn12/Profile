import React, { useState } from 'react';
import { X, Image as ImageIcon, Palette, Wand2, Loader2, Upload } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface ProfileConfig {
  avatarUrl: string | null;
  bannerUrl: string | null;
  themeColor: string;
}

interface ProfileEditorProps {
  config: ProfileConfig;
  onChange: (config: ProfileConfig) => void;
  onClose: () => void;
}

export default function ProfileEditor({ config, onChange, onClose }: ProfileEditorProps) {
  const [activeTab, setActiveTab] = useState<'avatar' | 'banner' | 'theme'>('avatar');
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (type: 'avatar' | 'banner') => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    setError(null);

    try {
      const response = await ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: prompt,
        config: {
          numberOfImages: 1,
          outputMimeType: 'image/jpeg',
          aspectRatio: type === 'avatar' ? '1:1' : '16:9',
        },
      });

      const base64EncodeString = response.generatedImages[0].image.imageBytes;
      const imageUrl = `data:image/jpeg;base64,${base64EncodeString}`;

      if (type === 'avatar') {
        onChange({ ...config, avatarUrl: imageUrl });
      } else {
        onChange({ ...config, bannerUrl: imageUrl });
      }
      setPrompt('');
    } catch (err: any) {
      console.error('Generation error:', err);
      setError(err.message || 'Failed to generate image. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'banner') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (type === 'avatar') {
        onChange({ ...config, avatarUrl: dataUrl });
      } else {
        onChange({ ...config, bannerUrl: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  };

  const PRESET_COLORS = [
    '#ff2d78', // Neon Pink (Default)
    '#b84fff', // Neon Purple
    '#00d4ff', // Neon Blue
    '#0ff',    // Neon Cyan
    '#39ff14', // Neon Green
    '#ff9900', // Neon Orange
    '#ff003c', // Cyber Red
    '#fdfd96', // Pastel Yellow
  ];

  return (
    <div className="profile-editor-overlay">
      <div className="profile-editor-modal card">
        <div className="editor-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, color: 'var(--text-primary)', fontFamily: 'Orbitron' }}>
            <Palette size={20} color="var(--neon-pink)" />
            Customize Profile
          </h3>
          <button onClick={onClose} className="close-btn" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="editor-tabs">
          <button 
            className={`editor-tab ${activeTab === 'avatar' ? 'active' : ''}`}
            onClick={() => setActiveTab('avatar')}
          >
            Avatar
          </button>
          <button 
            className={`editor-tab ${activeTab === 'banner' ? 'active' : ''}`}
            onClick={() => setActiveTab('banner')}
          >
            Banner
          </button>
          <button 
            className={`editor-tab ${activeTab === 'theme' ? 'active' : ''}`}
            onClick={() => setActiveTab('theme')}
          >
            Theme
          </button>
        </div>

        <div className="editor-content">
          {(activeTab === 'avatar' || activeTab === 'banner') && (
            <div className="image-editor-section">
              <div className="current-image-preview" style={{ 
                aspectRatio: activeTab === 'avatar' ? '1/1' : '16/9',
                backgroundImage: `url(${activeTab === 'avatar' ? config.avatarUrl : config.bannerUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundColor: 'rgba(0,0,0,0.5)'
              }}>
                {!(activeTab === 'avatar' ? config.avatarUrl : config.bannerUrl) && (
                  <div className="empty-preview">
                    <ImageIcon size={32} style={{ opacity: 0.5, marginBottom: '0.5rem' }} />
                    <span>No {activeTab} set</span>
                  </div>
                )}
              </div>

              <div className="editor-actions">
                <div className="ai-generation-box">
                  <label>Generate with AI</label>
                  <div className="ai-input-group">
                    <input 
                      type="text" 
                      placeholder={`Describe your ideal ${activeTab}...`}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      disabled={isGenerating}
                    />
                    <button 
                      onClick={() => handleGenerate(activeTab)} 
                      disabled={isGenerating || !prompt.trim()}
                      className="generate-btn"
                    >
                      {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
                      Generate
                    </button>
                  </div>
                  {error && <div className="error-message">{error}</div>}
                </div>

                <div className="upload-divider"><span>OR</span></div>

                <div className="upload-box">
                  <label className="upload-btn">
                    <Upload size={16} />
                    Upload Image
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => handleFileUpload(e, activeTab)} 
                      style={{ display: 'none' }}
                    />
                  </label>
                  {(activeTab === 'avatar' ? config.avatarUrl : config.bannerUrl) && (
                    <button 
                      className="remove-btn"
                      onClick={() => onChange({ ...config, [activeTab === 'avatar' ? 'avatarUrl' : 'bannerUrl']: null })}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'theme' && (
            <div className="theme-editor-section">
              <label style={{ display: 'block', marginBottom: '1rem', color: 'var(--text-muted)' }}>
                Primary Neon Color
              </label>
              
              <div className="color-presets">
                {PRESET_COLORS.map(color => (
                  <button
                    key={color}
                    className={`color-swatch ${config.themeColor === color ? 'active' : ''}`}
                    style={{ backgroundColor: color }}
                    onClick={() => onChange({ ...config, themeColor: color })}
                    aria-label={`Select color ${color}`}
                  />
                ))}
              </div>

              <div className="custom-color-picker">
                <label>Custom Color:</label>
                <div className="color-input-wrapper">
                  <input 
                    type="color" 
                    value={config.themeColor} 
                    onChange={(e) => onChange({ ...config, themeColor: e.target.value })}
                  />
                  <span className="color-hex">{config.themeColor.toUpperCase()}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
