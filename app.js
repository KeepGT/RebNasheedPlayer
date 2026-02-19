// app.js - Tema hatırlama, SEO dostu, IndexedDB kalıcı hafıza

document.addEventListener('DOMContentLoaded', () => {
    // ----- DOM bağlantıları -----
    const audio = document.getElementById('audio-player');
    const fileInput = document.getElementById('audio-file-input');
    const searchInput = document.getElementById('search-input');
    const playlistEl = document.getElementById('playlist');
    const emptyMsg = document.getElementById('empty-playlist-msg');
    const fileCountSpan = document.getElementById('file-count');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const playIcon = document.getElementById('play-icon');
    const speedSlider = document.getElementById('speed-slider');
    const speedValue = document.getElementById('speed-value');
    const volumeSlider = document.getElementById('volume-slider');
    const volumeIcon = document.getElementById('volume-icon');
    const progressBar = document.getElementById('progress-bar');
    const progressFill = document.getElementById('progress-fill');
    const currentTimeSpan = document.getElementById('current-time');
    const durationSpan = document.getElementById('duration-time');
    const trackNameSpan = document.getElementById('current-track-name');
    const themeToggle = document.getElementById('theme-toggle');
    const body = document.body;

    // ----- Tema yönetimi -----
    function setTheme(theme) {
        if (theme === 'light') {
            body.classList.add('light-theme');
        } else {
            body.classList.remove('light-theme');
        }
        localStorage.setItem('theme', theme);
    }

    function loadTheme() {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            setTheme(savedTheme);
        } else {
            // Varsayılan olarak sistem temasını kontrol edebilirsin ama koyu yapalım
            setTheme('dark');
        }
    }

    themeToggle.addEventListener('click', () => {
        if (body.classList.contains('light-theme')) {
            setTheme('dark');
        } else {
            setTheme('light');
        }
    });

    loadTheme(); // tema hatırla

    // ----- IndexedDB (kalıcı hafıza) -----
    const DB_NAME = 'MP3PlayerDB';
    const STORE_NAME = 'files';
    const DB_VERSION = 1;

    let db;
    let files = [];
    let filteredFiles = [];
    let currentFile = null;
    let currentObjectURL = null;
    let isPlaying = false;

    // IndexedDB aç
    function openDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                db = request.result;
                resolve(db);
            };
            request.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
                }
            };
        });
    }

    async function saveFileToDB(file) {
        const arrayBuffer = await file.arrayBuffer();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const record = {
                name: file.name,
                type: file.type,
                size: file.size,
                lastModified: file.lastModified,
                data: arrayBuffer
            };
            const request = store.add(record);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    function loadAllFilesFromDB() {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.getAll();
            request.onsuccess = () => {
                const records = request.result;
                const fileObjects = records.map(rec => {
                    const blob = new Blob([rec.data], { type: rec.type });
                    return new File([blob], rec.name, { type: rec.type, lastModified: rec.lastModified });
                });
                resolve(fileObjects);
            };
            request.onerror = () => reject(request.error);
        });
    }

    async function clearDB() {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const request = store.clear();
            request.onsuccess = resolve;
            request.onerror = reject;
        });
    }

    // ----- yardımcı fonksiyonlar -----
    const formatTime = (seconds) => {
        if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    };

    const escapeHTML = (str) => {
        return str.replace(/[&<>"]/g, function (m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            if (m === '"') return '&quot;';
            return m;
        });
    };

    // playlist render
    function renderPlaylist() {
        const query = searchInput.value.trim().toLowerCase();
        filteredFiles = files.filter(f => f.name.toLowerCase().includes(query));
        fileCountSpan.textContent = files.length;

        if (filteredFiles.length === 0) {
            playlistEl.innerHTML = '';
            emptyMsg.style.display = 'block';
            return;
        }
        emptyMsg.style.display = 'none';

        let html = '';
        filteredFiles.forEach((file, idx) => {
            const isActive = (currentFile === file);
            const activeClass = isActive ? 'active-track' : '';
            html += `<li data-index="${idx}" class="${activeClass}"><i class="fa-regular fa-file-audio"></i> ${escapeHTML(file.name)}</li>`;
        });
        playlistEl.innerHTML = html;

        document.querySelectorAll('#playlist li').forEach(li => {
            li.addEventListener('click', () => {
                const index = li.dataset.index;
                if (index !== undefined && filteredFiles[index]) {
                    playFile(filteredFiles[index]);
                }
            });
        });
    }

    function playFile(file) {
        if (currentObjectURL) {
            URL.revokeObjectURL(currentObjectURL);
            currentObjectURL = null;
        }
        currentFile = file;
        const newURL = URL.createObjectURL(file);
        currentObjectURL = newURL;
        audio.src = newURL;
        audio.load();
        audio.playbackRate = parseFloat(speedSlider.value);
        audio.play().then(() => {
            isPlaying = true;
            playIcon.className = 'fa-solid fa-pause';
            playPauseBtn.disabled = false;
            updateTrackInfo();
        }).catch(() => {
            isPlaying = false;
            playIcon.className = 'fa-solid fa-play';
        });
        renderPlaylist();
    }

    function updateTrackInfo() {
        trackNameSpan.innerHTML = currentFile
            ? `<i class="fa-regular fa-music"></i> ${escapeHTML(currentFile.name)}`
            : '<i class="fa-regular fa-music"></i> Neşit seçilmedi';
    }

    // ----- başlangıç: IndexedDB'den yükle -----
    (async function init() {
        try {
            await openDB();
            const savedFiles = await loadAllFilesFromDB();
            files = savedFiles;
            renderPlaylist();

            // Kullanıcı tercihlerini yükle (hız, ses)
            const savedSpeed = localStorage.getItem('playbackSpeed');
            if (savedSpeed) {
                speedSlider.value = savedSpeed;
                speedValue.textContent = parseFloat(savedSpeed).toFixed(2) + 'x';
                audio.playbackRate = parseFloat(savedSpeed);
            }
            const savedVolume = localStorage.getItem('volume');
            if (savedVolume) {
                volumeSlider.value = savedVolume;
                audio.volume = parseFloat(savedVolume);
                updateVolumeIcon(parseFloat(savedVolume));
            }
        } catch (err) {
            console.warn('IndexedDB okunamadı', err);
        }

        playPauseBtn.disabled = true;
        updateTrackInfo();
    })();

    // ----- Dosya yükleme -----
    fileInput.addEventListener('change', async (e) => {
        const selected = Array.from(e.target.files);
        if (!selected.length) return;

        for (const file of selected) {
            try {
                await saveFileToDB(file);
                files.push(file);
            } catch (err) {
                console.error('Dosya kaydedilemedi:', file.name, err);
            }
        }
        renderPlaylist();
        fileInput.value = '';
    });

    // arama
    searchInput.addEventListener('input', renderPlaylist);

    // play/pause
    playPauseBtn.addEventListener('click', () => {
        if (!currentFile) return;
        if (audio.paused) {
            audio.play().then(() => {
                isPlaying = true;
                playIcon.className = 'fa-solid fa-pause';
            });
        } else {
            audio.pause();
            isPlaying = false;
            playIcon.className = 'fa-solid fa-play';
        }
    });

    // hız
    speedSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        speedValue.textContent = val.toFixed(2) + 'x';
        audio.playbackRate = val;
        localStorage.setItem('playbackSpeed', val);
    });

    // ses
    function updateVolumeIcon(vol) {
        if (vol === 0) volumeIcon.className = 'fa-solid fa-volume-off';
        else if (vol < 0.5) volumeIcon.className = 'fa-solid fa-volume-low';
        else volumeIcon.className = 'fa-solid fa-volume-high';
    }

    volumeSlider.addEventListener('input', (e) => {
        const vol = parseFloat(e.target.value);
        audio.volume = vol;
        updateVolumeIcon(vol);
        localStorage.setItem('volume', vol);
    });

    volumeIcon.addEventListener('click', () => {
        if (audio.volume > 0) {
            audio.dataset.lastVolume = audio.volume;
            audio.volume = 0;
            volumeSlider.value = 0;
            updateVolumeIcon(0);
            localStorage.setItem('volume', 0);
        } else {
            const lastVol = parseFloat(audio.dataset.lastVolume) || 0.8;
            audio.volume = lastVol;
            volumeSlider.value = lastVol;
            updateVolumeIcon(lastVol);
            localStorage.setItem('volume', lastVol);
        }
    });

    // zaman güncelleme
    audio.addEventListener('loadedmetadata', () => {
        durationSpan.textContent = formatTime(audio.duration);
        playPauseBtn.disabled = false;
    });

    audio.addEventListener('timeupdate', () => {
        if (audio.duration) {
            const percent = (audio.currentTime / audio.duration) * 100;
            progressFill.style.width = percent + '%';
            currentTimeSpan.textContent = formatTime(audio.currentTime);
        }
    });

    audio.addEventListener('ended', () => {
        isPlaying = false;
        playIcon.className = 'fa-solid fa-play';
    });

    progressBar.addEventListener('click', (e) => {
        if (!audio.duration || isNaN(audio.duration)) return;
        const rect = progressBar.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width;
        const seekTime = (clickX / width) * audio.duration;
        audio.currentTime = seekTime;
    });

    // hafızayı temizle butonu
    const header = document.querySelector('.header-top');
    const clearBtn = document.createElement('button');
    clearBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Temizle';
    clearBtn.style.background = 'var(--control-bg)';
    clearBtn.style.border = '1px solid var(--accent)';
    clearBtn.style.color = 'var(--text-primary)';
    clearBtn.style.padding = '0.5rem 1rem';
    clearBtn.style.borderRadius = '2rem';
    clearBtn.style.marginLeft = '0.5rem';
    clearBtn.style.cursor = 'pointer';
    clearBtn.style.fontSize = '0.85rem';
    clearBtn.onclick = async () => {
        if (confirm('Tüm kayıtlı neşitler silinecek. Emin misin?')) {
            await clearDB();
            files = [];
            if (currentObjectURL) {
                URL.revokeObjectURL(currentObjectURL);
                currentObjectURL = null;
            }
            currentFile = null;
            audio.src = '';
            renderPlaylist();
            updateTrackInfo();
            playPauseBtn.disabled = true;
            playIcon.className = 'fa-solid fa-play';
        }
    };
    header.appendChild(clearBtn);
});