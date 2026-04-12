/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Twitter, Instagram, Tv, Play, Pause, Volume2, VolumeX, SkipBack, SkipForward, Plus, X, List, ImageOff, Search, AlertTriangle, Loader2, Share2, Check, Settings } from 'lucide-react';
import type { YouTubeProps } from 'react-youtube';
import Chat from './components/Chat';
import ProfileEditor from './components/ProfileEditor';

const YouTube = lazy(() => import('react-youtube'));

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [newVideoId, setNewVideoId] = useState('');
  const [playlist, setPlaylist] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playlistSearch, setPlaylistSearch] = useState('');
  const fetchedTitles = useRef<Set<string>>(new Set());
  const [videoTitles, setVideoTitles] = useState<Record<string, string>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [profileConfig, setProfileConfig] = useState({
    avatarUrl: null as string | null,
    bannerUrl: null as string | null,
    themeColor: '#ff2d78'
  });

  useEffect(() => {
    document.documentElement.style.setProperty('--neon-pink', profileConfig.themeColor);
  }, [profileConfig.themeColor]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  useEffect(() => {
    if (!player) return;
    const interval = setInterval(() => {
      const pl = player.getPlaylist();
      if (pl && pl.length > 0) {
        setPlaylist(prev => {
          if (prev.length !== pl.length) return pl;
          for (let i = 0; i < pl.length; i++) {
            if (prev[i] !== pl[i]) return pl;
          }
          return prev; // Return same reference if unchanged to prevent re-renders
        });
        setCurrentIndex(prev => {
          const next = player.getPlaylistIndex() || 0;
          return prev !== next ? next : prev;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [player]);

  useEffect(() => {
    const apiKey = import.meta.env.VITE_YOUTUBE_API_KEY;
    
    playlist.forEach(id => {
      if (!fetchedTitles.current.has(id)) {
        fetchedTitles.current.add(id);
        
        if (apiKey) {
          // Use official YouTube Data API if key is provided
          fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${apiKey}`)
            .then(res => res.json())
            .then(data => {
              if (data.items && data.items.length > 0) {
                setVideoTitles(prev => ({ ...prev, [id]: data.items[0].snippet.title }));
              }
            })
            .catch(() => {
              // Silently fail and fallback to "Track X"
            });
        } else {
          // Fallback to noembed proxy if no API key
          fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${id}`)
            .then(res => res.json())
            .then(data => {
              if (data.title) {
                setVideoTitles(prev => ({ ...prev, [id]: data.title }));
              }
            })
            .catch(() => {
              // Silently fail and fallback to "Track X"
            });
        }
      }
    });
  }, [playlist]);

  const onPlayerReady: YouTubeProps['onReady'] = (event) => {
    setPlayer(event.target);
    event.target.setVolume(volume);
  };

  const onPlayerStateChange: YouTubeProps['onStateChange'] = (event) => {
    // 1 = playing, 2 = paused
    if (event.data === 1) {
      setIsPlaying(true);
      setPlayerError(null); // Clear any previous errors when playback starts
      try { localStorage.setItem('yt-user-paused', 'false'); } catch(e) {}
    } else if (event.data === 2) {
      setIsPlaying(false);
      try { localStorage.setItem('yt-user-paused', 'true'); } catch(e) {}
    }
  };

  const onPlayerError: YouTubeProps['onError'] = (event) => {
    const code = event.data;
    let message = 'An unknown error occurred while trying to play this video.';
    
    if (code === 2) {
      message = 'The video request contained an invalid parameter.';
    } else if (code === 5) {
      message = 'This video cannot be played in the HTML5 player.';
    } else if (code === 100) {
      message = 'This video was not found. It may have been deleted or made private.';
    } else if (code === 101 || code === 150) {
      message = 'The owner of this video does not allow it to be played in embedded players.';
    }

    setPlayerError(message);
    setIsPlaying(false);

    // Auto-skip to the next video after 4 seconds
    setTimeout(() => {
      setPlayerError(null);
      if (event.target) {
        event.target.nextVideo();
      }
    }, 4000);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverIndex(null);
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    setDragOverIndex(null);
    if (draggedIndex === null || draggedIndex === dropIndex) return;

    const newPlaylist = [...playlist];
    const [draggedItem] = newPlaylist.splice(draggedIndex, 1);
    newPlaylist.splice(dropIndex, 0, draggedItem);

    let newCurrentIndex = currentIndex;
    if (draggedIndex === currentIndex) {
      newCurrentIndex = dropIndex;
    } else if (draggedIndex < currentIndex && dropIndex >= currentIndex) {
      newCurrentIndex--;
    } else if (draggedIndex > currentIndex && dropIndex <= currentIndex) {
      newCurrentIndex++;
    }

    setPlaylist(newPlaylist);
    setCurrentIndex(newCurrentIndex);

    if (player) {
      const currentTime = player.getCurrentTime() || 0;
      const isPlaying = player.getPlayerState() === 1;
      player.loadPlaylist(newPlaylist, newCurrentIndex, currentTime);
      if (!isPlaying) {
        setTimeout(() => player.pauseVideo(), 100);
      }
    }
    setDraggedIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const togglePlay = () => {
    if (player) {
      if (isPlaying) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    }
  };

  const playNext = () => {
    if (player) player.nextVideo();
  };

  const playPrevious = () => {
    if (player) player.previousVideo();
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = parseInt(e.target.value);
    setVolume(vol);
    if (player) {
      player.setVolume(vol);
      if (vol === 0) {
        setIsMuted(true);
        player.mute();
      } else if (isMuted) {
        setIsMuted(false);
        player.unMute();
      }
    }
  };

  const toggleMute = () => {
    if (player) {
      if (isMuted) {
        player.unMute();
        setIsMuted(false);
        if (volume === 0) {
          setVolume(50);
          player.setVolume(50);
        }
      } else {
        player.mute();
        setIsMuted(true);
      }
    }
  };

  const handleAddVideo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!player || !newVideoId.trim()) return;

    const currentList = player.getPlaylist() || [];
    const currentIndex = player.getPlaylistIndex() || 0;
    const currentTime = player.getCurrentTime() || 0;

    let videoId = newVideoId.trim();
    try {
      if (videoId.includes('youtube.com') || videoId.includes('youtu.be')) {
        const url = new URL(videoId);
        if (videoId.includes('youtu.be')) {
          videoId = url.pathname.slice(1);
        } else {
          videoId = url.searchParams.get('v') || videoId;
        }
      }
    } catch (err) {
      // Ignore invalid URL, assume it's a raw ID
    }

    if (currentList.length === 0) {
      player.loadPlaylist([videoId]);
    } else {
      player.loadPlaylist([...currentList, videoId], currentIndex, currentTime);
    }
    
    setNewVideoId('');
    setShowAddModal(false);
    
    // Force immediate update of playlist state
    setTimeout(() => {
      if (player) {
        setPlaylist(player.getPlaylist() || []);
        setCurrentIndex(player.getPlaylistIndex() || 0);
      }
    }, 500);
  };

  let initialAutoplay: 0 | 1 = 1;
  try {
    if (localStorage.getItem('yt-user-paused') === 'true') {
      initialAutoplay = 0;
    }
  } catch (e) {}

  const opts: YouTubeProps['opts'] = {
    playerVars: {
      listType: 'playlist',
      list: 'PLYsnd_LcCqslA_QaMyJuyVuqE96m2MxiW',
      controls: 0,
      disablekb: 1,
      modestbranding: 1,
      rel: 0,
      autoplay: initialAutoplay,
    },
  };

  useEffect(() => {
    // Sakura falling effect
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let particles: any[] = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    window.addEventListener('resize', resize);
    resize();

    class Sakura {
      x: number;
      y: number;
      size: number;
      speedX: number;
      speedY: number;
      angle: number;
      spin: number;

      constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height - canvas.height;
        this.size = Math.random() * 3 + 2;
        this.speedX = Math.random() * 2 - 1;
        this.speedY = Math.random() * 1 + 1;
        this.angle = Math.random() * 360;
        this.spin = Math.random() * 0.2 - 0.1;
      }

      update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.angle += this.spin;

        if (this.y > canvas.height) {
          this.y = -10;
          this.x = Math.random() * canvas.width;
        }
        if (this.x > canvas.width) {
          this.x = -10;
        } else if (this.x < -10) {
          this.x = canvas.width;
        }
      }

      draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate((this.angle * Math.PI) / 180);
        ctx.fillStyle = 'rgba(255, 183, 197, 0.6)';
        ctx.beginPath();
        ctx.arc(0, 0, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    const init = () => {
      particles = [];
      for (let i = 0; i < 50; i++) {
        particles.push(new Sakura());
      }
    };

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.update();
        p.draw();
      });
      animationFrameId = requestAnimationFrame(animate);
    };

    init();
    animate();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <>
      <canvas id="sakura-canvas" ref={canvasRef}></canvas>

      <div className="page-wrapper">
        {/* ══ PROFILE BANNER ══ */}
        <div className="profile-banner">
          <div className="banner-bg" style={profileConfig.bannerUrl ? { 
            backgroundImage: `linear-gradient(135deg, rgba(5,5,15,0.9) 0%, rgba(30,5,40,0.85) 50%, rgba(5,5,15,0.9) 100%), url(${profileConfig.bannerUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          } : {}}></div>
          <div className="banner-neon-line"></div>
          <div className="banner-kanji">アニメ<br />プロファイル</div>
          
          <button 
            className="edit-profile-btn"
            onClick={() => setShowProfileEditor(true)}
            style={{ position: 'absolute', top: '1rem', right: '1rem', zIndex: 10, background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.2)', color: 'var(--text-primary)', padding: '0.5rem', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            aria-label="Edit Profile"
          >
            <Settings size={18} />
          </button>

          <div className="banner-inner">
            <div className="avatar-wrap">
              <div className="avatar-ring">
                <div className="avatar-img" style={profileConfig.avatarUrl ? {
                  backgroundImage: `url(${profileConfig.avatarUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                } : {}}>
                  {!profileConfig.avatarUrl && <span className="avatar-emoji">🌸</span>}
                </div>
              </div>
              <div className="avatar-badge">✦</div>
            </div>

            <div className="profile-info">
              <div className="profile-tag">// Anime Profile — 2025</div>
              <div className="profile-name">Sakura<br />Yumemiru</div>
              <div className="profile-jp">夢見る桜 · Dreaming Cherry Blossom</div>
              
              <button 
                className="share-profile-btn" 
                onClick={handleShare}
                aria-label="Share Profile"
              >
                {shareCopied ? (
                  <>
                    <Check size={14} />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 size={14} />
                    <span>Share Profile</span>
                  </>
                )}
              </button>

              <div className="profile-bio">
                Lost in imaginary worlds, breathing anime air. Collector of stories, keeper of playlists, forever chasing that one scene that made me cry at 2 AM. ✨
              </div>
              <div className="tag-row">
                <span className="tag tag-pink">🌸 Shoujo</span>
                <span className="tag tag-purple">⚔️ Shounen</span>
                <span className="tag tag-blue">🎵 OST Lover</span>
                <span className="tag tag-pink">🎨 Artist</span>
                <span className="tag tag-purple">🌙 Night Owl</span>
              </div>
            </div>

            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-num">342</span>
                <span className="stat-label">Watched</span>
              </div>
              <div className="stat-item">
                <span className="stat-num">89</span>
                <span className="stat-label">Favorites</span>
              </div>
              <div className="stat-item">
                <span className="stat-num">12K</span>
                <span className="stat-label">Followers</span>
              </div>
            </div>
          </div>
        </div>

        {/* ══ MAIN GRID ══ */}
        <div className="main-grid">
          {/* YouTube Playlist */}
          <div className="card">
            <div className="section-header">
              <span className="section-label">▶ Playlist</span>
              <div className="section-line"></div>
            </div>
            <div className="yt-glow"></div>
            <div className="yt-container">
              <div className="yt-wrapper">
                {playerError && (
                  <div className="yt-error-overlay">
                    <div className="yt-error-message">
                      <AlertTriangle size={32} color="var(--neon-pink)" />
                      <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--neon-pink)' }}>Playback Error</span>
                      <span style={{ fontSize: '0.9rem', maxWidth: '250px' }}>{playerError}</span>
                      <span style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '0.5rem' }}>Skipping to next track...</span>
                    </div>
                  </div>
                )}
                {showPlaylist && (
                  <div className="yt-playlist-modal">
                    <div className="yt-playlist-header">
                      <h3 style={{ color: 'var(--neon-blue)', margin: 0, fontFamily: 'Orbitron', fontSize: '1rem' }}>Playlist Queue</h3>
                      <button type="button" className="yt-close-btn" onClick={() => setShowPlaylist(false)} aria-label="Close">
                        <X size={20} />
                      </button>
                    </div>
                    <div style={{ position: 'relative', marginBottom: '1rem' }}>
                      <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input
                        type="text"
                        placeholder="Search playlist..."
                        value={playlistSearch}
                        onChange={(e) => setPlaylistSearch(e.target.value)}
                        className="yt-playlist-search"
                        style={{ paddingLeft: '2.2rem' }}
                      />
                    </div>
                    <div className="yt-playlist-content">
                      {playlist.length > 0 ? playlist
                        .map((id, index) => ({ id, index }))
                        .filter(({ id, index }) => {
                          const title = videoTitles[id] || `Track ${index + 1}`;
                          const searchLower = playlistSearch.toLowerCase();
                          return title.toLowerCase().includes(searchLower) || id.toLowerCase().includes(searchLower);
                        })
                        .map(({ id, index }) => {
                        const title = videoTitles[id] || `Track ${index + 1}`;
                        return (
                          <div 
                            key={`${id}-${index}`} 
                            className={`yt-playlist-item ${index === currentIndex ? 'active' : ''} ${draggedIndex === index ? 'dragging' : ''} ${dragOverIndex === index ? 'drag-over' : ''}`}
                            draggable
                            onDragStart={(e) => handleDragStart(e, index)}
                            onDragOver={(e) => handleDragOver(e, index)}
                            onDragLeave={handleDragLeave}
                            onDrop={(e) => handleDrop(e, index)}
                            onDragEnd={handleDragEnd}
                            onClick={() => { player.playVideoAt(index); setShowPlaylist(false); }}
                            title={title}
                          >
                            <div className="yt-playlist-item-img-wrapper">
                              {imageErrors[id] ? (
                                <div className="yt-playlist-placeholder">
                                  <ImageOff size={20} />
                                  <span>Unavailable</span>
                                </div>
                              ) : (
                                <img 
                                  src={`https://img.youtube.com/vi/${id}/mqdefault.jpg`} 
                                  alt={title} 
                                  onError={() => setImageErrors(prev => ({ ...prev, [id]: true }))}
                                />
                              )}
                              <div className="yt-playlist-item-overlay">
                                <span>{title}</span>
                              </div>
                            </div>
                            <span className="yt-playlist-item-title">{title}</span>
                          </div>
                        );
                      }) : (
                        <div style={{color: 'var(--text-muted)', textAlign: 'center', gridColumn: '1 / -1', marginTop: '2rem'}}>
                          {playlist.length === 0 ? 'Loading playlist...' : 'No videos found.'}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {showAddModal && (
                  <div className="yt-add-modal">
                    <form onSubmit={handleAddVideo} className="yt-add-form">
                      <button type="button" className="yt-close-btn" onClick={() => setShowAddModal(false)} aria-label="Close">
                        <X size={20} />
                      </button>
                      <h3 style={{ color: 'var(--neon-pink)', marginBottom: '1rem', fontFamily: 'Orbitron', fontSize: '1rem' }}>Add to Playlist</h3>
                      <input
                        type="text"
                        placeholder="YouTube Video ID or URL"
                        value={newVideoId}
                        onChange={(e) => setNewVideoId(e.target.value)}
                        className="yt-add-input"
                        autoFocus
                      />
                      <button type="submit" className="yt-add-submit">Add Video</button>
                    </form>
                  </div>
                )}
                <Suspense fallback={
                  <div className="w-full h-full flex flex-col items-center justify-center bg-black/50 text-[var(--neon-pink)]">
                    <Loader2 size={32} className="animate-spin mb-2" />
                    <span style={{ fontFamily: 'Orbitron', fontSize: '0.9rem' }}>Loading Player...</span>
                  </div>
                }>
                  <YouTube 
                    videoId="" 
                    opts={opts} 
                    onReady={onPlayerReady} 
                    onStateChange={onPlayerStateChange} 
                    onError={onPlayerError}
                    className="w-full h-full"
                    iframeClassName="w-full h-full"
                  />
                </Suspense>
                <div className="yt-controls">
                  <button className="yt-btn" onClick={playPrevious} aria-label="Previous Video">
                    <SkipBack size={18} />
                  </button>
                  <button className="yt-btn" onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"}>
                    {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                  </button>
                  <button className="yt-btn" onClick={playNext} aria-label="Next Video">
                    <SkipForward size={18} />
                  </button>
                  <div className="yt-volume-wrapper">
                    <button className="yt-btn" style={{width: '30px', height: '30px', border: 'none', background: 'transparent'}} onClick={toggleMute}>
                      {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
                    </button>
                    <input 
                      type="range" 
                      min="0" 
                      max="100" 
                      value={isMuted ? 0 : volume} 
                      onChange={handleVolumeChange}
                      className="yt-volume-slider"
                      aria-label="Volume"
                    />
                  </div>
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                    <button className="yt-btn" onClick={() => setShowPlaylist(true)} aria-label="View Playlist">
                      <List size={18} />
                    </button>
                    <button className="yt-btn" onClick={() => setShowAddModal(true)} aria-label="Add Video">
                      <Plus size={18} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="now-playing" style={{ marginTop: '1rem' }}>
              <div className="np-disc">🎵</div>
              <div className="np-info">
                <div className="np-title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {playlist.length > 0 && playlist[currentIndex] ? (videoTitles[playlist[currentIndex]] || `Track ${currentIndex + 1}`) : 'Anime OST Playlist'}
                </div>
                <div className="np-artist">Curated by Sakura Yumemiru</div>
              </div>
              <div className="np-wave">
                <span></span><span></span><span></span><span></span><span></span>
              </div>
            </div>

            <div className="yt-inline-playlist">
              {playlist.length > 0 ? playlist.map((id, index) => {
                const title = videoTitles[id] || `Track ${index + 1}`;
                return (
                  <div 
                    key={`inline-${id}-${index}`} 
                    className={`yt-inline-item ${index === currentIndex ? 'active' : ''} ${draggedIndex === index ? 'dragging' : ''} ${dragOverIndex === index ? 'drag-over' : ''}`}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, index)}
                    onDragEnd={handleDragEnd}
                    onClick={() => { if (player) player.playVideoAt(index); }}
                  >
                    {imageErrors[id] ? (
                      <div className="yt-inline-thumb" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.05)' }}>
                        <ImageOff size={16} color="var(--neon-pink)" />
                      </div>
                    ) : (
                      <img 
                        src={`https://img.youtube.com/vi/${id}/default.jpg`} 
                        alt={title} 
                        className="yt-inline-thumb"
                        onError={() => setImageErrors(prev => ({ ...prev, [id]: true }))}
                      />
                    )}
                    <span className="yt-inline-title">{title}</span>
                  </div>
                );
              }) : (
                <div style={{color: 'var(--text-muted)', textAlign: 'center', padding: '1rem', fontSize: '0.85rem'}}>Loading playlist...</div>
              )}
            </div>
          </div>

          {/* About */}
          <div className="card">
            <div className="section-header">
              <span className="section-label">◈ About Me</span>
              <div className="section-line"></div>
            </div>
            <div className="info-grid">
              <div className="info-row">
                <span className="info-icon">🌏</span>
                <div>
                  <span className="info-key">Location</span>
                  <span className="info-val">Tokyo, Japan 🗾</span>
                </div>
              </div>
              <div className="info-row">
                <span className="info-icon">⭐</span>
                <div>
                  <span className="info-key">All-Time Fav</span>
                  <span className="info-val">Attack on Titan · Spirited Away</span>
                </div>
              </div>
              <div className="info-row">
                <span className="info-icon">📅</span>
                <div>
                  <span className="info-key">Anime Fan Since</span>
                  <span className="info-val">2014 · 10+ years</span>
                </div>
              </div>
              <div className="info-row">
                <span className="info-icon">🎭</span>
                <div>
                  <span className="info-key">Genres I Love</span>
                  <span className="info-val">Isekai, Slice of Life, Mecha</span>
                </div>
              </div>
              <div className="info-row">
                <span className="info-icon">💬</span>
                <div>
                  <span className="info-key">Currently Watching</span>
                  <span className="info-val">Dungeon Meshi · Solo Leveling</span>
                </div>
              </div>
            </div>

            {/* Activity bars */}
            <div style={{ marginTop: '1.25rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '0.75rem', fontFamily: "'Noto Sans JP', sans-serif" }}>
                Genre Activity
              </div>
              <div className="activity-row">
                <span className="activity-label">Shōnen</span>
                <div className="activity-bar">
                  <div className="activity-fill" style={{ width: '88%', background: 'linear-gradient(90deg, var(--neon-pink), var(--neon-purple))' }}></div>
                </div>
                <span className="activity-pct">88%</span>
              </div>
              <div className="activity-row">
                <span className="activity-label">Isekai</span>
                <div className="activity-bar">
                  <div className="activity-fill" style={{ width: '75%', background: 'linear-gradient(90deg, var(--neon-purple), var(--neon-blue))', animationDelay: '.15s' }}></div>
                </div>
                <span className="activity-pct">75%</span>
              </div>
              <div className="activity-row">
                <span className="activity-label">Romance</span>
                <div className="activity-bar">
                  <div className="activity-fill" style={{ width: '62%', background: 'linear-gradient(90deg, var(--neon-pink), #ff7eb3)', animationDelay: '.3s' }}></div>
                </div>
                <span className="activity-pct">62%</span>
              </div>
              <div className="activity-row">
                <span className="activity-label">Mecha</span>
                <div className="activity-bar">
                  <div className="activity-fill" style={{ width: '45%', background: 'linear-gradient(90deg, var(--neon-blue), var(--neon-cyan))', animationDelay: '.45s' }}></div>
                </div>
                <span className="activity-pct">45%</span>
              </div>
            </div>
          </div>

          {/* Anime Reviews */}
          <div className="card full-width">
            <div className="section-header">
              <span className="section-label">★ Recent Reviews</span>
              <div className="section-line"></div>
            </div>
            <div className="reviews-grid">
              <div className="review-card">
                <div className="review-header">
                  <div className="review-title">Frieren: Beyond Journey's End</div>
                  <div className="review-rating">★★★★★</div>
                </div>
                <div className="review-desc">
                  A beautiful, melancholic masterpiece about time, memory, and the connections we make. The animation and soundtrack are breathtaking.
                </div>
              </div>
              <div className="review-card">
                <div className="review-header">
                  <div className="review-title">Jujutsu Kaisen S2</div>
                  <div className="review-rating">★★★★☆</div>
                </div>
                <div className="review-desc">
                  Incredible action sequences and emotional weight. MAPPA delivered an unforgettable experience despite the pacing issues.
                </div>
              </div>
              <div className="review-card">
                <div className="review-header">
                  <div className="review-title">Apothecary Diaries</div>
                  <div className="review-rating">★★★★★</div>
                </div>
                <div className="review-desc">
                  Maomao is one of the best protagonists in years. The mysteries are engaging and the historical setting is beautifully realized.
                </div>
              </div>
            </div>
          </div>

          {/* AI Chat */}
          <Chat />

          {/* Comment Section */}
          <div className="card full-width">
            <div className="section-header">
              <span className="section-label" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                💬 Guestbook
                <span className="live-indicator" title="Live Chat Active"></span>
              </span>
              <div className="section-line"></div>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Leave a message, share your favorite anime, or just say hi! ✨
            </p>
            <div className="comment-box-wrapper">
              <div className="comment-box-glow"></div>
              <div className="comment-box">
                <iframe 
                  src="https://www3.cbox.ws/box/?boxid=3552760&boxtag=IvaAUi" 
                  width="100%" 
                  height="450" 
                  allowtransparency="true" 
                  allow="autoplay" 
                  frameBorder="0" 
                  marginHeight={0} 
                  marginWidth={0} 
                  scrolling="auto"
                  title="Guestbook Comments"
                ></iframe>
              </div>
            </div>
          </div>
        </div>

        {/* ══ FOOTER ══ */}
        <div className="profile-footer">
          <div className="social-links">
            <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="social-btn" aria-label="Twitter" title="Twitter">
              <Twitter size={22} />
            </a>
            <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" className="social-btn" aria-label="Instagram" title="Instagram">
              <Instagram size={22} />
            </a>
            <a href="https://myanimelist.net" target="_blank" rel="noopener noreferrer" className="social-btn" aria-label="MyAnimeList" title="MyAnimeList">
              <Tv size={22} />
            </a>
          </div>
          <div className="footer-text">© 2025 Sakura Yumemiru</div>
        </div>
      </div>
      {showProfileEditor && (
        <ProfileEditor 
          config={profileConfig} 
          onChange={setProfileConfig} 
          onClose={() => setShowProfileEditor(false)} 
        />
      )}
    </>
  );
}
