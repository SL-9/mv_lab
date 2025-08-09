// 画像から動画生成ツール - メインJavaScript

class VideoGenerator {
    constructor() {
        this.currentStep = 1;
        this.uploadedImage = null;
        this.selectedMotion = null;
        this.motionSettings = {
            duration: 5,
            intensity: 5,
            loop: false,
            sparkleSize: 4,
            sparkleOpacity: 4,
            crystalSize: 5,
            crystalOpacity: 4,
            crystalFullscreen: false,
            particleDensity: 5,
            particleSize: 4,
            particleSpeed: 3,
            glowIntensity: 5,
            glowRadius: 4,
            glowColorShift: 3,
            auroraFlow: 5,
            auroraVibrancy: 6,
            auroraHeight: 4
        };
        this.videoGeneratorReady = false;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.videoMimeType = 'video/webm';
        this.videoExtension = 'webm';
        this.canvas = null;
        this.ctx = null;
        this.animationId = null;
        this.isPlaying = false;
        this.startTime = null;
        this.sparkles = [];
        this.crystals = [];
        this.particles = [];
        this.auroraWaves = [];
        this.maxSparkles = 20;
        this.recordingCanvas = null;
        this.recordingStream = null;
        this.ffmpeg = null;
        this.ffmpegReady = false;
        
        this.init();
    }

    async init() {
        this.setupEventListeners();
        this.setupDarkMode();
        await this.initVideoGenerator();
    }

    async initVideoGenerator() {
        console.log('▶️ ブラウザネイティブ動画生成機能を初期化...');
        
        try {
            // ブラウザの動画生成機能の状態をチェック
            let retryCount = 0;
            const maxRetries = 50; // 5秒間待機
            
            while (!window.videoGeneratorStatus?.ready && retryCount < maxRetries) {
                // エラーが発生している場合は早めに終了
                if (window.videoGeneratorStatus?.error) {
                    throw new Error(`動画生成機能の初期化に失敗: ${window.videoGeneratorStatus.error.message}`);
                }
                
                console.log(`🔄 動画生成機能の初期化を待機中... (${retryCount + 1}/${maxRetries})`);
                await new Promise(resolve => setTimeout(resolve, 100));
                retryCount++;
            }
            
            // タイムアウトチェック
            if (!window.videoGeneratorStatus?.ready) {
                const errorMsg = window.videoGeneratorStatus?.error 
                    ? `動画生成機能エラー: ${window.videoGeneratorStatus.error.message}`
                    : '動画生成機能の初期化がタイムアウトしました';
                throw new Error(errorMsg);
            }
            
            console.log('✅ 動画生成機能の初期化確認完了');
            
            // サポートされている動画形式を取得
            this.supportedVideoFormats = window.videoGeneratorStatus.supportedFormats || [];
            
            // 優先する動画形式を選択
            if (this.supportedVideoFormats.includes('video/webm;codecs=vp9')) {
                this.videoMimeType = 'video/webm;codecs=vp9';
                this.videoExtension = 'webm';
            } else if (this.supportedVideoFormats.includes('video/webm;codecs=vp8')) {
                this.videoMimeType = 'video/webm;codecs=vp8';
                this.videoExtension = 'webm';
            } else if (this.supportedVideoFormats.includes('video/webm')) {
                this.videoMimeType = 'video/webm';
                this.videoExtension = 'webm';
            } else if (this.supportedVideoFormats.includes('video/mp4')) {
                this.videoMimeType = 'video/mp4';
                this.videoExtension = 'mp4';
            } else {
                throw new Error('サポートされた動画形式が見つかりません');
            }
            
            console.log(`✅ 使用する動画形式: ${this.videoMimeType}`);
            
            // MediaRecorder関連の初期化
            this.mediaRecorder = null;
            this.recordedChunks = [];
            this.recordingCanvas = null;
            this.recordingStream = null;
            
            console.log('✅ ブラウザネイティブ動画生成機能の初期化完了');
            return true;
            
        } catch (error) {
            console.error('❌ 動画生成機能の初期化エラー:', error);
            this.videoGeneratorReady = false;
            throw error;
        }
    }

    async initFFmpeg() {
        if (this.ffmpegReady) {
            return true;
        }

        try {
            console.log('🔧 FFmpeg初期化を開始...');
            
            // FFmpegライブラリが利用可能かチェック
            if (typeof FFmpeg === 'undefined') {
                throw new Error('FFmpegライブラリが読み込まれていません');
            }

            // FFmpegインスタンスを作成
            this.ffmpeg = new FFmpeg();
            
            // FFmpegを初期化
            await this.ffmpeg.load();
            
            this.ffmpegReady = true;
            console.log('✅ FFmpeg初期化完了');
            return true;
            
        } catch (error) {
            console.error('❌ FFmpeg初期化エラー:', error);
            this.ffmpegReady = false;
            throw error;
        }
    }

    setupEventListeners() {
        // ダークモード切替
        document.getElementById('darkModeToggle').addEventListener('click', () => {
            this.toggleDarkMode();
        });

        // ステップ1: 画像アップロード
        const dropZone = document.getElementById('dropZone');
        const imageInput = document.getElementById('imageInput');

        dropZone.addEventListener('click', () => imageInput.click());
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('border-blue-500', 'bg-blue-50', 'dark:bg-blue-900');
        });
        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('border-blue-500', 'bg-blue-50', 'dark:bg-blue-900');
        });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('border-blue-500', 'bg-blue-50', 'dark:bg-blue-900');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleImageUpload(files[0]);
            }
        });

        imageInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleImageUpload(e.target.files[0]);
            }
        });

        document.getElementById('nextToMotion').addEventListener('click', () => {
            this.goToStep(2);
        });

        // ステップ2: モーション選択
        document.querySelectorAll('.motion-option').forEach(option => {
            option.addEventListener('click', () => {
                this.selectMotion(option.dataset.motion);
            });
        });

        document.getElementById('durationSlider').addEventListener('input', (e) => {
            this.motionSettings.duration = parseInt(e.target.value);
            document.getElementById('durationValue').textContent = `${e.target.value}秒`;
        });

        document.getElementById('intensitySlider').addEventListener('input', (e) => {
            this.motionSettings.intensity = parseInt(e.target.value);
            document.getElementById('intensityValue').textContent = e.target.value;
        });

        document.getElementById('loopToggle').addEventListener('change', (e) => {
            this.motionSettings.loop = e.target.checked;
            // プレビューが再生中の場合は再開
            if (this.isPlaying) {
                this.resetPreview();
                this.playPreview();
            }
        });

        document.getElementById('sparkleSizeSlider').addEventListener('input', (e) => {
            this.motionSettings.sparkleSize = parseInt(e.target.value);
            document.getElementById('sparkleSizeValue').textContent = e.target.value;
        });

        document.getElementById('sparkleOpacitySlider').addEventListener('input', (e) => {
            this.motionSettings.sparkleOpacity = parseInt(e.target.value);
            document.getElementById('sparkleOpacityValue').textContent = e.target.value;
        });

        document.getElementById('crystalSizeSlider').addEventListener('input', (e) => {
            this.motionSettings.crystalSize = parseInt(e.target.value);
            document.getElementById('crystalSizeValue').textContent = e.target.value;
        });

        document.getElementById('crystalOpacitySlider').addEventListener('input', (e) => {
            this.motionSettings.crystalOpacity = parseInt(e.target.value);
            document.getElementById('crystalOpacityValue').textContent = e.target.value;
        });

        document.getElementById('crystalFullscreenToggle').addEventListener('change', (e) => {
            this.motionSettings.crystalFullscreen = e.target.checked;
        });

        // パーティクル設定
        document.getElementById('particleDensitySlider').addEventListener('input', (e) => {
            this.motionSettings.particleDensity = parseInt(e.target.value);
            document.getElementById('particleDensityValue').textContent = e.target.value;
        });

        document.getElementById('particleSizeSlider').addEventListener('input', (e) => {
            this.motionSettings.particleSize = parseInt(e.target.value);
            document.getElementById('particleSizeValue').textContent = e.target.value;
        });

        document.getElementById('particleSpeedSlider').addEventListener('input', (e) => {
            this.motionSettings.particleSpeed = parseInt(e.target.value);
            document.getElementById('particleSpeedValue').textContent = e.target.value;
        });



        // オーロラ設定
        document.getElementById('auroraFlowSlider').addEventListener('input', (e) => {
            this.motionSettings.auroraFlow = parseInt(e.target.value);
            document.getElementById('auroraFlowValue').textContent = e.target.value;
        });

        document.getElementById('auroraVibrancySlider').addEventListener('input', (e) => {
            this.motionSettings.auroraVibrancy = parseInt(e.target.value);
            document.getElementById('auroraVibrancyValue').textContent = e.target.value;
        });

        document.getElementById('auroraHeightSlider').addEventListener('input', (e) => {
            this.motionSettings.auroraHeight = parseInt(e.target.value);
            document.getElementById('auroraHeightValue').textContent = e.target.value;
        });

        document.getElementById('nextToPreview').addEventListener('click', () => {
            this.goToStep(3);
        });

        document.getElementById('backToUpload').addEventListener('click', () => {
            this.goToStep(1);
        });

        document.getElementById('nextToPreview').addEventListener('click', () => {
            this.goToStep(3);
        });

        // ステップ3: プレビュー
        document.getElementById('playPreview').addEventListener('click', () => {
            this.playPreview();
        });

        document.getElementById('pausePreview').addEventListener('click', () => {
            this.pausePreview();
        });

        document.getElementById('resetPreview').addEventListener('click', () => {
            this.resetPreview();
        });

        document.getElementById('backToMotion').addEventListener('click', () => {
            this.goToStep(2);
        });

        document.getElementById('nextToExport').addEventListener('click', () => {
            this.goToStep(4);
        });

        // ステップ4: 動画書き出し
        document.getElementById('backToPreview').addEventListener('click', () => {
            this.goToStep(3);
        });

        document.getElementById('startExport').addEventListener('click', () => {
            this.startVideoExport();
        });

        document.getElementById('createNew').addEventListener('click', () => {
            this.resetAll();
        });
    }

    setupDarkMode() {
        // システム設定に基づいてダークモードを初期化
        if (localStorage.theme === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    }

    toggleDarkMode() {
        if (document.documentElement.classList.contains('dark')) {
            document.documentElement.classList.remove('dark');
            localStorage.theme = 'light';
        } else {
            document.documentElement.classList.add('dark');
            localStorage.theme = 'dark';
        }
    }

    handleImageUpload(file) {
        if (!file.type.startsWith('image/')) {
            alert('画像ファイルを選択してください。');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            this.uploadedImage = new Image();
            this.uploadedImage.onload = () => {
                document.getElementById('previewImg').src = e.target.result;
                document.getElementById('imagePreview').classList.remove('hidden');
            };
            this.uploadedImage.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    selectMotion(motionType) {
        this.selectedMotion = motionType;
        
        // パーティクル配列をクリア（新しいモーションに切り替え時）
        this.sparkles = [];
        this.crystals = [];
        this.particles = [];
        this.auroraWaves = [];
        
        // 選択状態を更新
        document.querySelectorAll('.motion-option').forEach(option => {
            option.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50', 'dark:bg-blue-900');
        });
        
        const selectedOption = document.querySelector(`[data-motion="${motionType}"]`);
        selectedOption.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50', 'dark:bg-blue-900');
        
        // 設定パネルを表示
        document.getElementById('motionSettings').classList.remove('hidden');
        
        // 全ての専用設定を非表示にする
        const sparkleSettings = document.getElementById('sparkleSettings');
        const crystalSettings = document.getElementById('crystalSettings');
        const particlesSettings = document.getElementById('particlesSettings');
        const auroraSettings = document.getElementById('auroraSettings');
        
        sparkleSettings.classList.add('hidden');
        crystalSettings.classList.add('hidden');
        particlesSettings.classList.add('hidden');
        auroraSettings.classList.add('hidden');
        
        // 選択されたエフェクトの設定を表示
        if (motionType === 'sparkle') {
            sparkleSettings.classList.remove('hidden');
        } else if (motionType === 'crystal') {
            crystalSettings.classList.remove('hidden');
        } else if (motionType === 'particles') {
            particlesSettings.classList.remove('hidden');
        } else if (motionType === 'aurora') {
            auroraSettings.classList.remove('hidden');
        }
        
        // 次へボタンを有効化
        document.getElementById('nextToPreview').disabled = false;
        document.getElementById('nextToPreview').classList.remove('opacity-50', 'cursor-not-allowed');
    }

    goToStep(step) {
        // 現在のステップを非表示
        document.getElementById(`step${this.currentStep}`).classList.add('hidden');
        
        // 新しいステップを表示
        document.getElementById(`step${step}`).classList.remove('hidden');
        
        // ステップインジケーターを更新
        this.updateStepIndicator(step);
        
        this.currentStep = step;

        // ステップ3の場合、プレビューを準備
        if (step === 3) {
            this.setupPreview();
        }
    }

    updateStepIndicator(activeStep) {
        document.querySelectorAll('.step-indicator').forEach((indicator, index) => {
            const stepNumber = index + 1;
            const circle = indicator.querySelector('div');
            const text = indicator.querySelector('span');

            if (stepNumber <= activeStep) {
                circle.classList.remove('bg-gray-300', 'dark:bg-gray-600', 'text-gray-600', 'dark:text-gray-400');
                circle.classList.add('bg-blue-500', 'text-white');
                text.classList.remove('text-gray-600', 'dark:text-gray-400');
                text.classList.add('text-blue-500', 'dark:text-blue-400');
            } else {
                circle.classList.add('bg-gray-300', 'dark:bg-gray-600', 'text-gray-600', 'dark:text-gray-400');
                circle.classList.remove('bg-blue-500', 'text-white');
                text.classList.add('text-gray-600', 'dark:text-gray-400');
                text.classList.remove('text-blue-500', 'dark:text-blue-400');
            }
        });
    }

    setupPreview() {
        this.canvas = document.getElementById('previewCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // キャンバスサイズを設定
        const containerWidth = this.canvas.parentElement.clientWidth;
        this.canvas.width = Math.min(800, containerWidth);
        this.canvas.height = (this.canvas.width * 9) / 16; // 16:9のアスペクト比

        document.getElementById('previewLoading').classList.add('hidden');
        this.resetPreview();
    }

    playPreview() {
        if (this.isPlaying) return;
        
        this.isPlaying = true;
        this.startTime = performance.now();
        this.animate();
    }

    pausePreview() {
        this.isPlaying = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }

    resetPreview() {
        this.pausePreview();
        this.startTime = null;
        this.sparkles = []; // スパークルをクリア
        this.drawFrame(0);
    }

    animate() {
        if (!this.isPlaying) return;

        const currentTime = performance.now();
        const elapsed = (currentTime - this.startTime) / 1000;
        let progress = elapsed / this.motionSettings.duration;
        
        // ループが有効な場合は進行度を0-1の範囲で循環させる
        if (this.motionSettings.loop) {
            // より精密なループ処理でシームレスな繰り返しを実現
            progress = progress - Math.floor(progress);
            
            // ループの終端でのスムージング処理
            if (progress > 0.98) {
                // ループ終端近くでのスムージング
                const smoothFactor = (1 - progress) / 0.02; // 0.98-1.0の範囲でスムージング
                progress = 1 - (smoothFactor * 0.02);
            } else if (progress < 0.02) {
                // ループ開始近くでのスムージング
                const smoothFactor = progress / 0.02; // 0.0-0.02の範囲でスムージング
                progress = smoothFactor * 0.02;
            }
        } else {
            progress = Math.min(progress, 1);
        }

        // 進行度を正規化して精度を向上
        progress = Math.max(0, Math.min(1, progress));

        this.drawFrame(progress);

        if (progress < 1 || this.motionSettings.loop) {
            this.animationId = requestAnimationFrame(() => this.animate());
        } else {
            this.isPlaying = false;
        }
    }

    drawFrame(progress) {
        if (!this.uploadedImage || !this.ctx) return;

        // キャンバスをクリア
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // 画像のアスペクト比を計算
        const imgAspect = this.uploadedImage.width / this.uploadedImage.height;
        const canvasAspect = this.canvas.width / this.canvas.height;

        let drawWidth, drawHeight, drawX, drawY;

        if (imgAspect > canvasAspect) {
            drawHeight = this.canvas.height;
            drawWidth = drawHeight * imgAspect;
            drawX = (this.canvas.width - drawWidth) / 2;
            drawY = 0;
        } else {
            drawWidth = this.canvas.width;
            drawHeight = drawWidth / imgAspect;
            drawX = 0;
            drawY = (this.canvas.height - drawHeight) / 2;
        }

        // モーションエフェクトを適用
        this.ctx.save();
        this.applyMotionEffect(progress, drawX, drawY, drawWidth, drawHeight);
        this.ctx.drawImage(this.uploadedImage, drawX, drawY, drawWidth, drawHeight);
        this.ctx.restore();
        
        // スパークルエフェクトの場合は追加でパーティクルを描画
        if (this.selectedMotion === 'sparkle') {
            this.updateSparkles(progress, drawX, drawY, drawWidth, drawHeight);
            this.drawSparkles();
        }
        
        // クリスタルエフェクトの場合は追加で結晶を描画
        if (this.selectedMotion === 'crystal') {
            this.drawCrystalEffects(progress, drawX, drawY, drawWidth, drawHeight);
        }
        
        // パーティクルエフェクトの場合は追加でパーティクルを描画
        if (this.selectedMotion === 'particles') {
            this.updateParticles(progress, drawX, drawY, drawWidth, drawHeight);
            this.drawParticles();
        }
        
        // オーロラエフェクトの場合は追加でオーロラを描画
        if (this.selectedMotion === 'aurora') {
            this.drawAuroraEffect(progress, drawX, drawY, drawWidth, drawHeight);
        }
    }

    applyMotionEffect(progress, x, y, width, height) {
        const intensity = this.motionSettings.intensity / 10;
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;

        switch (this.selectedMotion) {
            case 'kenburns':
                // Ken Burns効果（ズームイン・アウト）- ループ対応
                let scale;
                if (this.motionSettings.loop) {
                    // ループ時は0.5周期でズームイン・アウトを繰り返す
                    scale = 1 + Math.sin(progress * Math.PI * 2) * 0.15 * intensity;
                } else {
                    scale = 1 + (progress * 0.3 * intensity);
                }
                this.ctx.translate(centerX, centerY);
                this.ctx.scale(scale, scale);
                this.ctx.translate(-centerX, -centerY);
                break;

            case 'pan':
                // パン効果（横移動）- 既にループ対応済み
                const panDistance = 50 * intensity;
                const panX = Math.sin(progress * Math.PI * 2) * panDistance;
                this.ctx.translate(panX, 0);
                break;

            case 'fade':
                // フェード効果 - 既にループ対応済み
                const alpha = 0.3 + (Math.sin(progress * Math.PI * 4) * 0.3 * intensity);
                this.ctx.globalAlpha = Math.max(0.1, Math.min(1, alpha));
                break;

            case 'rotate':
                // 回転効果 - ループ対応
                let rotation;
                if (this.motionSettings.loop) {
                    // ループ時は連続回転
                    rotation = progress * Math.PI * 2 * intensity * 0.1;
                } else {
                    rotation = progress * Math.PI * 0.1 * intensity;
                }
                this.ctx.translate(centerX, centerY);
                this.ctx.rotate(rotation);
                this.ctx.translate(-centerX, -centerY);
                break;

            case 'slide':
                // スライド効果 - ループ対応（円運動）
                const slideRadius = 30 * intensity;
                const slideX = Math.sin(progress * Math.PI * 2) * slideRadius;
                const slideY = Math.cos(progress * Math.PI * 2) * slideRadius * 0.7;
                this.ctx.translate(slideX, slideY);
                break;

            case 'pulse':
                // パルス効果 - 既にループ対応済み
                const pulseScale = 1 + Math.sin(progress * Math.PI * 6) * 0.1 * intensity;
                this.ctx.translate(centerX, centerY);
                this.ctx.scale(pulseScale, pulseScale);
                this.ctx.translate(-centerX, -centerY);
                break;
                
            case 'sparkle':
                // スパークル効果 - 画像は動かさない（静止）
                // 何も変換を適用しない
                break;
                
            case 'crystal':
                // クリスタル効果 - 画像は動かさない（静止）
                // 何も変換を適用しない
                break;
        }
    }

    createSparkle(imageX, imageY, imageWidth, imageHeight) {
        const sizeMultiplier = this.motionSettings.sparkleSize / 5; // 1-2倍の範囲
        const opacityMultiplier = this.motionSettings.sparkleOpacity / 10; // 0.1-1.0の範囲
        
        return {
            x: imageX + Math.random() * imageWidth,
            y: imageY + Math.random() * imageHeight,
            size: (Math.random() * 8 + 4) * sizeMultiplier, // より大きなサイズ
            opacity: (Math.random() * 0.6 + 0.2) * opacityMultiplier, // より透明
            speed: Math.random() * 2 + 1,
            angle: Math.random() * Math.PI * 2,
            life: Math.random() * 3 + 2, // より長いライフタイム
            maxLife: Math.random() * 3 + 2,
            twinkle: Math.random() * Math.PI * 2,
            color: this.getSparkleColor()
        };
    }

    getSparkleColor() {
        const colors = [
            'rgba(255, 255, 255, ',
            'rgba(255, 255, 0, ',
            'rgba(255, 215, 0, ',
            'rgba(255, 192, 203, ',
            'rgba(173, 216, 230, ',
            'rgba(255, 182, 193, '
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    updateSparkles(progress, imageX, imageY, imageWidth, imageHeight) {
        const intensity = this.motionSettings.intensity / 10;
        const deltaTime = 1/60; // 60fpsを仮定
        
        // 新しいスパークルを生成
        if (this.sparkles.length < this.maxSparkles * intensity && Math.random() < 0.3) {
            this.sparkles.push(this.createSparkle(imageX, imageY, imageWidth, imageHeight));
        }
        
        // スパークルを更新
        for (let i = this.sparkles.length - 1; i >= 0; i--) {
            const sparkle = this.sparkles[i];
            
            // ライフタイムを減らす
            sparkle.life -= deltaTime;
            
            // 位置を更新（ゆっくりと上昇）
            sparkle.y -= sparkle.speed * deltaTime * 10;
            sparkle.x += Math.sin(sparkle.angle + progress * 4) * 0.5;
            
            // キラキラ効果のためのサイズ変化
            sparkle.twinkle += deltaTime * 8;
            sparkle.size = (sparkle.size * 0.8) + (Math.sin(sparkle.twinkle) * 2 + 3) * 0.2;
            
            // 透明度をライフタイムに基づいて調整
            sparkle.opacity = (sparkle.life / sparkle.maxLife) * (Math.sin(sparkle.twinkle) * 0.3 + 0.7);
            
            // ライフタイムが終了したら削除
            if (sparkle.life <= 0 || sparkle.y < imageY - 50) {
                this.sparkles.splice(i, 1);
            }
        }
    }

    // フェードイン・フェードアウトの計算ヘルパー関数
    calculateFadeFactor(progress) {
        const fadeInDuration = 0.15; // 15%の時間でフェードイン
        const fadeOutDuration = 0.15; // 15%の時間でフェードアウト
        
        if (progress <= fadeInDuration) {
            // フェードイン
            return progress / fadeInDuration;
        } else if (progress >= (1 - fadeOutDuration)) {
            // フェードアウト
            return (1 - progress) / fadeOutDuration;
        } else {
            // 通常の表示
            return 1;
        }
    }

    drawSparkles() {
        this.ctx.save();
        
        // 現在のアニメーション進行度を取得
        const currentTime = Date.now();
        const animationDuration = this.motionSettings.duration * 1000;
        const progress = this.startTime ? ((currentTime - this.startTime) % animationDuration) / animationDuration : 0;
        const fadeFactor = this.calculateFadeFactor(progress);
        
        for (const sparkle of this.sparkles) {
            // メインのスターを描画（フェード効果を適用）
            const adjustedOpacity = Math.max(0, Math.min(1, sparkle.opacity * fadeFactor));
            this.ctx.globalAlpha = adjustedOpacity;
            this.drawStar(sparkle.x, sparkle.y, sparkle.size, sparkle.color);
            
            // 大きな光のハロー効果（外側）
            this.ctx.globalAlpha = sparkle.opacity * 0.15 * fadeFactor; // より透明
            this.ctx.fillStyle = sparkle.color + '0.1)';
            this.ctx.beginPath();
            this.ctx.arc(sparkle.x, sparkle.y, sparkle.size * 4, 0, Math.PI * 2); // より大きなハロー
            this.ctx.fill();
            
            // 中間のハロー効果
            this.ctx.globalAlpha = sparkle.opacity * 0.25 * fadeFactor;
            this.ctx.fillStyle = sparkle.color + '0.2)';
            this.ctx.beginPath();
            this.ctx.arc(sparkle.x, sparkle.y, sparkle.size * 2.5, 0, Math.PI * 2);
            this.ctx.fill();
            
            // 内側の明るいハロー
            this.ctx.globalAlpha = sparkle.opacity * 0.4 * fadeFactor;
            this.ctx.fillStyle = sparkle.color + '0.3)';
            this.ctx.beginPath();
            this.ctx.arc(sparkle.x, sparkle.y, sparkle.size * 1.5, 0, Math.PI * 2);
            this.ctx.fill();
        }
        
        this.ctx.restore();
    }

    drawStar(x, y, size, color) {
        const spikes = 4;
        const outerRadius = size;
        const innerRadius = size * 0.4;
        
        this.ctx.save();
        this.ctx.translate(x, y);
        this.ctx.rotate(Date.now() * 0.001); // 回転アニメーション
        
        this.ctx.fillStyle = color + '1)';
        this.ctx.beginPath();
        
        for (let i = 0; i < spikes * 2; i++) {
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const angle = (i * Math.PI) / spikes;
            const px = Math.cos(angle) * radius;
            const py = Math.sin(angle) * radius;
            
            if (i === 0) {
                this.ctx.moveTo(px, py);
            } else {
                this.ctx.lineTo(px, py);
            }
        }
        
        this.ctx.closePath();
        this.ctx.fill();
        
        // グロー効果
        this.ctx.shadowColor = color + '0.8)';
        this.ctx.shadowBlur = size;
        this.ctx.fill();
        
        this.ctx.restore();
    }

    drawCrystalEffects(progress, imageX, imageY, imageWidth, imageHeight) {
        this.ctx.save();
        
        const sizeMultiplier = this.motionSettings.crystalSize / 5; // 0.2-2.0の範囲
        const opacityMultiplier = this.motionSettings.crystalOpacity / 10; // 0.1-1.0の範囲
        const isFullscreen = this.motionSettings.crystalFullscreen;
        const fadeFactor = this.calculateFadeFactor(progress);
        
        if (isFullscreen) {
            // フルスクリーンモード: キャンバス全体に結晶を配置
            const crystalCount = Math.floor(8 + sizeMultiplier * 4); // 8-24個の結晶
            const canvasWidth = this.canvas.width;
            const canvasHeight = this.canvas.height;
            
            for (let i = 0; i < crystalCount; i++) {
                // ランダムな位置でも固定的な配置
                const seedX = Math.sin(i * 2.5) * 0.5 + 0.5; // 0-1の範囲
                const seedY = Math.cos(i * 1.8) * 0.5 + 0.5; // 0-1の範囲
                const baseX = canvasWidth * seedX;
                const baseY = canvasHeight * seedY;
                
                // 微細な浮遊動作
                const floatX = baseX + Math.sin(progress * Math.PI * 2 + i * 0.5) * 30;
                const floatY = baseY + Math.cos(progress * Math.PI * 1.5 + i * 0.3) * 25;
                
                // 結晶のサイズと透明度（フルスクリーンでは少し小さめ）
                const crystalSize = (25 + Math.sin(progress * Math.PI * 3 + i) * 8) * sizeMultiplier * 0.8;
                const crystalOpacity = (0.25 + Math.sin(progress * Math.PI * 4 + i) * 0.15) * opacityMultiplier * fadeFactor;
                
                // 結晶の回転角度
                const rotation = progress * Math.PI * 0.4 + i * Math.PI / 4;
                
                this.drawCrystal(floatX, floatY, crystalSize, crystalOpacity, rotation);
            }
        } else {
            // 通常モード: 画像周辺に結晶を配置
            const crystalCount = Math.floor(3 + sizeMultiplier * 2); // 3-7個の結晶
            
            for (let i = 0; i < crystalCount; i++) {
                // 各結晶の位置を計算（固定位置 + 微細な動き）
                const angle = (i / crystalCount) * Math.PI * 2;
                const radius = Math.min(imageWidth, imageHeight) * 0.3;
                const baseX = imageX + imageWidth / 2 + Math.cos(angle) * radius;
                const baseY = imageY + imageHeight / 2 + Math.sin(angle) * radius;
                
                // 微細な浮遊動作
                const floatX = baseX + Math.sin(progress * Math.PI * 2 + i) * 20;
                const floatY = baseY + Math.cos(progress * Math.PI * 1.5 + i) * 15;
                
                // 結晶のサイズと透明度
                const crystalSize = (30 + Math.sin(progress * Math.PI * 3 + i) * 10) * sizeMultiplier;
                const crystalOpacity = (0.3 + Math.sin(progress * Math.PI * 4 + i) * 0.2) * opacityMultiplier * fadeFactor;
                
                // 結晶の回転角度
                const rotation = progress * Math.PI * 0.5 + i * Math.PI / 3;
                
                this.drawCrystal(floatX, floatY, crystalSize, crystalOpacity, rotation);
            }
        }
        
        this.ctx.restore();
    }

    drawCrystal(x, y, size, opacity, rotation) {
        this.ctx.save();
        this.ctx.translate(x, y);
        this.ctx.rotate(rotation);
        
        // 結晶のメインボディ（六角形）
        this.drawHexagon(0, 0, size, opacity);
        
        // 結晶の内部構造（小さな六角形）
        this.drawHexagon(0, 0, size * 0.6, opacity * 0.5);
        this.drawHexagon(0, 0, size * 0.3, opacity * 0.3);
        
        // 結晶の光の反射（線）
        this.drawCrystalReflections(size, opacity);
        
        // 結晶の中心部分（明るいコア）
        this.drawCrystalCore(size, opacity);
        
        this.ctx.restore();
    }

    drawHexagon(x, y, size, opacity) {
        this.ctx.save();
        
        // 六角形のグラデーション
        const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, size);
        gradient.addColorStop(0, `rgba(200, 230, 255, ${opacity * 0.8})`);
        gradient.addColorStop(0.3, `rgba(150, 200, 255, ${opacity * 0.6})`);
        gradient.addColorStop(0.7, `rgba(100, 150, 255, ${opacity * 0.4})`);
        gradient.addColorStop(1, `rgba(50, 100, 200, ${opacity * 0.2})`);
        
        this.ctx.fillStyle = gradient;
        this.ctx.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.8})`;
        this.ctx.lineWidth = 2;
        
        // 六角形を描画
        this.ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = (i * Math.PI) / 3;
            const px = x + Math.cos(angle) * size;
            const py = y + Math.sin(angle) * size;
            
            if (i === 0) {
                this.ctx.moveTo(px, py);
            } else {
                this.ctx.lineTo(px, py);
            }
        }
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawCrystalReflections(size, opacity) {
        this.ctx.save();
        
        this.ctx.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.6})`;
        this.ctx.lineWidth = 1;
        this.ctx.lineCap = 'round';
        
        // 結晶の内部の線（光の反射）
        for (let i = 0; i < 6; i++) {
            const angle = (i * Math.PI) / 3;
            const startX = Math.cos(angle) * size * 0.3;
            const startY = Math.sin(angle) * size * 0.3;
            const endX = Math.cos(angle) * size * 0.8;
            const endY = Math.sin(angle) * size * 0.8;
            
            this.ctx.beginPath();
            this.ctx.moveTo(startX, startY);
            this.ctx.lineTo(endX, endY);
            this.ctx.stroke();
        }
        
        // 中心からの放射状の線
        for (let i = 0; i < 3; i++) {
            const angle = (i * Math.PI) / 1.5;
            this.ctx.beginPath();
            this.ctx.moveTo(0, 0);
            this.ctx.lineTo(Math.cos(angle) * size * 0.7, Math.sin(angle) * size * 0.7);
            this.ctx.stroke();
        }
        
        this.ctx.restore();
    }

    drawCrystalCore(size, opacity) {
        // 結晶の中心の明るい部分
        const gradient = this.ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.2);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
        gradient.addColorStop(0.5, `rgba(230, 240, 255, ${opacity * 0.7})`);
        gradient.addColorStop(1, `rgba(200, 220, 255, ${opacity * 0.3})`);
        
        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, size * 0.2, 0, Math.PI * 2);
        this.ctx.fill();
        
        // キラキラ効果（小さな光の点）
        for (let i = 0; i < 4; i++) {
            const angle = (i * Math.PI) / 2;
            const distance = size * 0.4;
            const x = Math.cos(angle) * distance;
            const y = Math.sin(angle) * distance;
            
            this.ctx.fillStyle = `rgba(255, 255, 255, ${opacity * 0.8})`;
            this.ctx.beginPath();
            this.ctx.arc(x, y, 2, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }

    async startVideoExport() {
        console.log('🎥 ブラウザネイティブ動画書き出しを開始...');
        
        // UIを更新
        document.getElementById('exportProgress').classList.remove('hidden');
        document.getElementById('startExport').disabled = true;
        
        try {
            // 基本的な事前チェック
            this.updateProgress(1, '事前チェック中...');
            
            if (!this.uploadedImage) {
                throw new Error('画像がアップロードされていません。画像をアップロードしてください。');
            }
            
            if (!this.selectedMotion) {
                throw new Error('モーションエフェクトが選択されていません。エフェクトを選択してください。');
            }
            
            if (!this.canvas || !this.ctx) {
                throw new Error('キャンバスが初期化されていません。ページをリロードしてください。');
            }
            
            // 動画生成機能の初期化状態をチェック
            this.updateProgress(3, '動画生成機能を初期化中...');
            
            if (!this.videoGeneratorReady) {
                console.log('🔄 動画生成機能が未初期化のため、初期化します...');
                await this.initVideoGenerator();
                this.videoGeneratorReady = true;
            }
            
            if (!window.videoGeneratorStatus?.ready) {
                throw new Error('動画生成機能が利用できません。ChromeまたはFirefoxの最新版を使用してください。');
            }
            
            this.updateProgress(10, '動画生成機能準備完了、動画生成を開始...');
            
            // ブラウザネイティブ動画生成を実行
            await this.generateVideoNative();
            
        } catch (error) {
            console.error('❌ 動画書き出しエラー:', error);
            
            // エラーメッセージを詳細化
            let errorMessage = '動画の書き出し中にエラーが発生しました。';
            
            if (error.message) {
                errorMessage += `\n\n詳細: ${error.message}`;
            }
            
            // エラーの種類に応じた詳細なアドバイス
            if (error.message.includes('サポート') || error.message.includes('ブラウザ')) {
                errorMessage += '\n\n🌐 ブラウザサポートの問題:\n1. ChromeまたはFirefoxの最新版を使用\n2. ブラウザを最新版に更新\n3. シークレットモードで試行\n4. ブラウザの拡張機能を無効化';
            } else if (error.message.includes('画像') || error.message.includes('モーション')) {
                errorMessage += '\n\n📋 設定の問題:\n1. 画像ファイルをアップロードしてください\n2. モーションエフェクトを選択してください\n3. 画像形式（JPG、PNG）を確認\n4. 最初のステップから再開';
            } else {
                errorMessage += '\n\n🛠️ 一般的な解決策:\n1. ページをリロード\n2. ブラウザを再起動\n3. 別のデバイスで試行\n4. 時間をおいて再試行';
            }
            
            alert(errorMessage);
            
            // UIをリセット
            document.getElementById('exportProgress').classList.add('hidden');
            
        } finally {
            // ボタンを有効化
            document.getElementById('startExport').disabled = false;
        }
    }

    async generateVideoNative() {
        try {
            // ユーザーが選択したフォーマットを取得
            const selectedFormat = document.getElementById('formatSelect').value || 'mp4';
            
            console.log(`🎬 ${selectedFormat.toUpperCase()}形式でブラウザネイティブ動画生成を開始...`);
            
            // 選択されたフォーマットに応じてMIMEタイプを決定
            let recordingMimeType, recordingExtension;
            
            if (selectedFormat === 'mp4') {
                // MP4の場合、より互換性の高いコーデックを試行
                const mp4Options = [
                    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
                    'video/mp4;codecs=avc1.42E01E',
                    'video/mp4;codecs=h264',
                    'video/mp4'
                ];
                
                recordingMimeType = null;
                for (const option of mp4Options) {
                    if (MediaRecorder.isTypeSupported(option)) {
                        recordingMimeType = option;
                        console.log(`✅ 使用するMP4コーデック: ${option}`);
                        break;
                    }
                }
                
                if (!recordingMimeType) {
                    console.warn('⚠️ MP4がサポートされていません。WebMを使用します。');
                    recordingMimeType = this.videoMimeType;
                    recordingExtension = this.videoExtension;
                } else {
                    recordingExtension = 'mp4';
                }
            } else {
                // WebMの場合は既存の設定を使用
                recordingMimeType = this.videoMimeType;
                recordingExtension = this.videoExtension;
            }
            
            // 録画用のキャンバスを作成（元のキャンバスとは別）
            this.recordingCanvas = document.createElement('canvas');
            this.recordingCanvas.width = this.canvas.width;
            this.recordingCanvas.height = this.canvas.height;
            const recordingCtx = this.recordingCanvas.getContext('2d');
            
            // キャンバスからストリームを取得
            const fps = 30;
            this.recordingStream = this.recordingCanvas.captureStream(fps);
            
            if (!this.recordingStream) {
                throw new Error('キャンバスストリームの取得に失敗しました。ブラウザがサポートしていません。');
            }
            
            // WebM用のMIMEタイプを使用
            // recordingMimeTypeとrecordingExtensionは上で既に定義済み
            
            console.log(`📹 WebM録画設定: ${fps}fps, ${recordingMimeType}`);
            
            // MediaRecorderを初期化
            this.recordedChunks = [];
            
            try {
                this.mediaRecorder = new MediaRecorder(this.recordingStream, {
                    mimeType: recordingMimeType,
                    videoBitsPerSecond: this.getVideoBitrate()
                });
                
                // 実際に使用される形式を保存
                this.currentRecordingMimeType = recordingMimeType;
                this.currentRecordingExtension = recordingExtension;
            } catch (recorderError) {
                console.error('MediaRecorder初期化エラー:', recorderError);
                throw new Error(`動画録画機能の初期化に失敗しました。ブラウザがサポートしていません。`);
            }
            
            // MediaRecorderイベントリスナーを設定
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                    console.log(`📊 録画データ受信: ${event.data.size} bytes`);
                }
            };
            
            this.mediaRecorder.onstop = () => {
                console.log('✅ 録画停止完了');
            };
            
            this.mediaRecorder.onerror = (event) => {
                console.error('❌ MediaRecorder エラー:', event.error);
            };
            
            this.updateProgress(15, '録画を開始中...');
            
            // 録画開始
            this.mediaRecorder.start(100); // 100ms間隔でデータを収集
            console.log('🔴 録画開始');
            
            // アニメーションを録画
            const duration = this.motionSettings.duration * 1000; // ミリ秒に変換
            const startTime = performance.now();
            let frameCount = 0;
            
            const recordFrame = async (currentTime) => {
                const elapsed = currentTime - startTime;
                let progress = elapsed / duration;
                
                // ループが有効な場合の進行度処理
                if (this.motionSettings.loop) {
                    // ループの場合、進行度を0-1の範囲で循環させる
                    progress = progress - Math.floor(progress);
                } else {
                    // ループなしの場合、1で停止
                    progress = Math.min(progress, 1);
                }
                
                // 進行度を正規化
                progress = Math.max(0, Math.min(1, progress));
                
                // フレームを描画（録画用キャンバスに）
                recordingCtx.clearRect(0, 0, this.recordingCanvas.width, this.recordingCanvas.height);
                
                // 元のキャンバスの内容を描画
                this.drawFrame(progress);
                recordingCtx.drawImage(this.canvas, 0, 0);
                
                frameCount++;
                
                // プログレス更新
                const recordProgress = 15 + (progress * 70);
                this.updateProgress(recordProgress, `録画中... ${Math.round(progress * 100)}%`);
                
                // 適度な間隔でログ出力
                if (frameCount % 30 === 0) {
                    console.log(`🎬 フレーム ${frameCount} 録画中... ${Math.round(progress * 100)}%`);
                }
                
                // 録画継続判定
                let shouldContinue = false;
                if (this.motionSettings.loop) {
                    // ループの場合、設定された時間まで録画継続
                    shouldContinue = elapsed < duration;
                } else {
                    // ループなしの場合、progress < 1まで録画
                    shouldContinue = progress < 1;
                }
                
                if (shouldContinue) {
                    requestAnimationFrame(recordFrame);
                } else {
                    // 録画完了
                    console.log(`✅ 録画完了: ${frameCount}フレーム (${(elapsed/1000).toFixed(1)}秒)`);
                    this.updateProgress(85, '録画を停止中...');
                    
                    // 録画停止
                    this.mediaRecorder.stop();
                    
                    // 録画停止の完了を待機
                    await new Promise((resolve) => {
                        this.mediaRecorder.onstop = () => {
                            console.log('✅ 録画停止処理完了');
                            resolve();
                        };
                    });
                    
                    // 動画ファイルを作成
                    await this.createVideoFile();
                }
            };
            
            // 録画開始
            requestAnimationFrame(recordFrame);
            
        } catch (error) {
            console.error('❌ ネイティブ動画生成エラー:', error);
            
            // クリーンアップ
            this.cleanupRecording();
            
            throw error;
        }
    }
    
    getVideoBitrate() {
        const quality = document.getElementById('qualitySelect')?.value || 'medium';
        
        switch (quality) {
            case 'high':
                return 8000000; // 8 Mbps
            case 'medium':
                return 4000000; // 4 Mbps
            case 'low':
                return 2000000; // 2 Mbps
            default:
                return 4000000;
        }
    }
    
    async createVideoFile() {
        try {
            this.updateProgress(90, '動画ファイルを作成中...');
            
            if (this.recordedChunks.length === 0) {
                throw new Error('録画データが見つかりません');
            }
            
            // 録画データからBlobを作成（実際に使用されたMIMEタイプを使用）
            const finalMimeType = this.currentRecordingMimeType || this.videoMimeType;
            const finalExtension = this.currentRecordingExtension || this.videoExtension;
            const videoBlob = new Blob(this.recordedChunks, { type: finalMimeType });
            console.log(`✅ 動画ファイル作成完了: ${videoBlob.size} bytes, ${finalMimeType}`);
            
            // ダウンロードリンクを作成
            const url = URL.createObjectURL(videoBlob);
            const downloadBtn = document.getElementById('downloadVideo');
            const fileName = `generated_video_${new Date().getTime()}.${finalExtension}`;
            
            downloadBtn.onclick = () => {
                console.log('📥 ダウンロードを開始:', fileName);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                
                // メモリ解放
                setTimeout(() => {
                    URL.revokeObjectURL(url);
                }, 1000);
            };
            
            this.updateProgress(95, 'クリーンアップ中...');
            
            // クリーンアップ
            this.cleanupRecording();
            
            this.updateProgress(100, '完了！');
            
            // UIを更新
            document.getElementById('exportProgress').classList.add('hidden');
            document.getElementById('exportComplete').classList.remove('hidden');
            document.getElementById('createNew').classList.remove('hidden');
            
            console.log('🎉 ブラウザネイティブ動画生成が完全に完了しました！');
            
        } catch (error) {
            console.error('❌ 動画ファイル作成エラー:', error);
            this.cleanupRecording();
            throw error;
        }
    }
    
    cleanupRecording() {
        try {
            if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
                this.mediaRecorder.stop();
            }
            
            if (this.recordingStream) {
                this.recordingStream.getTracks().forEach(track => track.stop());
                this.recordingStream = null;
            }
            
            if (this.recordingCanvas) {
                this.recordingCanvas = null;
            }
            
            this.mediaRecorder = null;
            this.recordedChunks = [];
            
            console.log('🧹 録画リソースのクリーンアップ完了');
        } catch (error) {
            console.error('❌ クリーンアップエラー:', error);
        }
    }
    
    // FFmpegベースの動画生成メソッド（QuickTime互換のMP4生成用）
    async generateVideoLegacy() {
        console.log('🎬 動画生成を開始...');
        
        try {
            // FFmpegの初期化を確認
            this.updateProgress(5, 'FFmpegの初期化中...');
            if (!this.ffmpegReady) {
                await this.initFFmpeg();
            }
            
            // フレーム生成の準備
            this.updateProgress(15, 'フレーム生成の準備中...');
            
            const fps = 30;
            const totalFrames = Math.max(1, this.motionSettings.duration * fps);
            console.log(`📊 総フレーム数: ${totalFrames}, 持続時間: ${this.motionSettings.duration}秒`);
            
            // フレームを一つずつ生成してFFmpegに書き込み
            for (let i = 0; i < totalFrames; i++) {
                const progress = totalFrames > 1 ? i / (totalFrames - 1) : 0;
                
                // フレームを描画
                try {
                    this.drawFrame(progress);
                } catch (drawError) {
                    console.error(`❌ フレーム ${i + 1} 描画エラー:`, drawError);
                    throw new Error(`フレーム ${i + 1} の描画中にエラーが発生しました`);
                }
                
                // キャンバスをPNGデータに変換
                let blob;
                try {
                    blob = await new Promise((resolve, reject) => {
                        this.canvas.toBlob((result) => {
                            if (result) {
                                resolve(result);
                            } else {
                                reject(new Error('キャンバスからのデータ変換に失敗'));
                            }
                        }, 'image/png', 0.95);
                    });
                } catch (blobError) {
                    console.error(`❌ フレーム ${i + 1} Blob変換エラー:`, blobError);
                    throw new Error(`フレーム ${i + 1} のデータ変換に失敗しました`);
                }
                
                // FFmpegにファイルとして書き込み
                const fileName = `frame_${i.toString().padStart(4, '0')}.png`;
                try {
                    const arrayBuffer = await blob.arrayBuffer();
                    await this.ffmpeg.writeFile(fileName, new Uint8Array(arrayBuffer));
                } catch (writeError) {
                    console.error(`❌ フレーム ${i + 1} 書き込みエラー:`, writeError);
                    throw new Error(`フレーム ${i + 1} のFFmpegへの書き込みに失敗しました`);
                }
                
                // プログレス更新
                const frameProgress = 15 + (i / totalFrames) * 50;
                this.updateProgress(frameProgress, `フレーム生成中... ${i + 1}/${totalFrames}`);
                
                // 適度な間隔でログ出力
                if (i % 10 === 0 || i === totalFrames - 1) {
                    console.log(`🖼️ フレーム ${i + 1}/${totalFrames} 完了`);
                }
            }

            console.log('🎥 FFmpegで動画エンコードを開始...');
            this.updateProgress(70, '動画エンコード中...');

            // 出力設定を取得
            const format = document.getElementById('formatSelect').value || 'mp4';
            const quality = document.getElementById('qualitySelect').value || 'medium';
            const outputFile = `output.${format}`;
            
            console.log(`📹 出力設定: ${format}形式, ${quality}品質`);
            
            // FFmpegコマンドを構築
            const ffmpegArgs = [
                '-framerate', '30',
                '-i', 'frame_%04d.png',
                '-c:v', format === 'mp4' ? 'libx264' : 'libvpx-vp9',
                '-pix_fmt', 'yuv420p',
                '-t', this.motionSettings.duration.toString()
            ];

            // 品質設定を追加
            if (quality === 'high') {
                ffmpegArgs.push('-crf', '18');
            } else if (quality === 'medium') {
                ffmpegArgs.push('-crf', '23');
            } else {
                ffmpegArgs.push('-crf', '28');
            }

            ffmpegArgs.push(outputFile);
            
            console.log('🔧 FFmpegコマンド:', ffmpegArgs.join(' '));

            // FFmpegで動画を生成
            try {
                await this.ffmpeg.exec(ffmpegArgs);
                console.log('✅ FFmpegエンコード完了');
            } catch (ffmpegError) {
                console.error('❌ FFmpegエンコードエラー:', ffmpegError);
                throw new Error(`動画エンコード中にエラーが発生しました。フレーム数や持続時間を確認してください。`);
            }

            this.updateProgress(85, '動画ファイルを読み込み中...');

            // 生成された動画ファイルを読み込み
            let videoData;
            try {
                videoData = await this.ffmpeg.readFile(outputFile);
                console.log(`✅ 動画ファイル読み込み完了: ${videoData.length} bytes`);
            } catch (readError) {
                console.error('❌ 動画ファイル読み込みエラー:', readError);
                throw new Error(`生成された動画ファイルの読み込みに失敗しました。`);
            }
            
            // Blobを作成
            const mimeType = format === 'mp4' ? 'video/mp4' : 'video/webm';
            const videoBlob = new Blob([videoData.buffer], { type: mimeType });
            console.log(`✅ 動画 Blob 作成完了: ${videoBlob.size} bytes, ${mimeType}`);
            
            this.updateProgress(90, 'ダウンロードの準備中...');

            // ダウンロードリンクを作成
            const url = URL.createObjectURL(videoBlob);
            const downloadBtn = document.getElementById('downloadVideo');
            const fileName = `generated_video_${new Date().getTime()}.${format}`;
            
            downloadBtn.onclick = () => {
                console.log('📥 ダウンロードを開始:', fileName);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            };

            this.updateProgress(95, 'クリーンアップ中...');
            
            // 一時ファイルをクリーンアップ
            console.log('🧹 一時ファイルをクリーンアップ中...');
            let cleanupCount = 0;
            
            for (let i = 0; i < totalFrames; i++) {
                const fileName = `frame_${i.toString().padStart(4, '0')}.png`;
                try {
                    await this.ffmpeg.deleteFile(fileName);
                    cleanupCount++;
                } catch (e) {
                    // ファイルが存在しない場合は無視
                }
            }
            
            try {
                await this.ffmpeg.deleteFile(outputFile);
                cleanupCount++;
            } catch (e) {
                // ファイルが存在しない場合は無視
            }
            
            console.log(`✅ クリーンアップ完了: ${cleanupCount}個のファイルを削除`);
            
            this.updateProgress(100, '完了！');
            
            // UIを更新
            document.getElementById('exportProgress').classList.add('hidden');
            document.getElementById('exportComplete').classList.remove('hidden');
            document.getElementById('createNew').classList.remove('hidden');
            
            console.log('🎉 動画生成が完全に完了しました！');
            
        } catch (error) {
            // 全体的なエラーハンドリング
            console.error('❌ 動画生成処理中にエラーが発生:', error);
            throw error; // エラーを再スロー
        }
    }

    // パーティクルエフェクト実装
    updateParticles(progress, imageX, imageY, imageWidth, imageHeight) {
        const density = this.motionSettings.particleDensity;
        const maxParticles = Math.floor(density * 8); // 8-80個の範囲
        
        // パーティクルが不足している場合は追加
        while (this.particles.length < maxParticles) {
            this.particles.push(this.createParticle(imageX, imageY, imageWidth, imageHeight));
        }
        
        // パーティクルが多すぎる場合は削除
        while (this.particles.length > maxParticles) {
            this.particles.pop();
        }
        
        // 各パーティクルの位置と状態を更新
        this.particles.forEach(particle => {
            const speed = this.motionSettings.particleSpeed * 0.5;
            particle.x += particle.vx * speed;
            particle.y += particle.vy * speed;
            particle.life += 0.01;
            
            // 画面外に出たパーティクルをリセット
            if (particle.x < -50 || particle.x > this.canvas.width + 50 || 
                particle.y < -50 || particle.y > this.canvas.height + 50) {
                Object.assign(particle, this.createParticle(imageX, imageY, imageWidth, imageHeight));
            }
            
            // 透明度の変化（ふわふわ感）
            particle.opacity = 0.3 + 0.4 * Math.sin(particle.life * 2 + particle.phase);
            particle.size = particle.baseSize * (0.8 + 0.4 * Math.sin(particle.life * 1.5 + particle.phase));
        });
    }
    
    createParticle(imageX, imageY, imageWidth, imageHeight) {
        const canvasWidth = this.canvas.width;
        const canvasHeight = this.canvas.height;
        
        return {
            x: Math.random() * canvasWidth,
            y: Math.random() * canvasHeight,
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            baseSize: this.motionSettings.particleSize * (2 + Math.random() * 4),
            size: 0,
            opacity: Math.random() * 0.7 + 0.3,
            life: Math.random() * Math.PI * 2,
            phase: Math.random() * Math.PI * 2,
            type: Math.random() < 0.7 ? 'dust' : 'orb' // 70% dust, 30% orb
        };
    }
    
    drawParticles() {
        // 現在のアニメーション進行度を取得
        const currentTime = Date.now();
        const animationDuration = this.motionSettings.duration * 1000;
        const progress = this.startTime ? ((currentTime - this.startTime) % animationDuration) / animationDuration : 0;
        const fadeFactor = this.calculateFadeFactor(progress);
        
        this.particles.forEach(particle => {
            this.ctx.save();
            this.ctx.globalAlpha = particle.opacity * fadeFactor;
            
            if (particle.type === 'dust') {
                // ホコリのような小さな粒子
                const gradient = this.ctx.createRadialGradient(
                    particle.x, particle.y, 0,
                    particle.x, particle.y, particle.size
                );
                gradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
                gradient.addColorStop(0.5, 'rgba(255, 255, 200, 0.4)');
                gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
                
                this.ctx.fillStyle = gradient;
                this.ctx.beginPath();
                this.ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
                this.ctx.fill();
            } else {
                // 光る球体
                const gradient = this.ctx.createRadialGradient(
                    particle.x, particle.y, 0,
                    particle.x, particle.y, particle.size * 1.5
                );
                gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
                gradient.addColorStop(0.3, 'rgba(200, 220, 255, 0.6)');
                gradient.addColorStop(0.7, 'rgba(150, 200, 255, 0.3)');
                gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
                
                this.ctx.fillStyle = gradient;
                this.ctx.beginPath();
                this.ctx.arc(particle.x, particle.y, particle.size * 1.5, 0, Math.PI * 2);
                this.ctx.fill();
                
                // 内側のコア
                this.ctx.fillStyle = `rgba(255, 255, 255, ${particle.opacity * 0.8 * fadeFactor})`;
                this.ctx.beginPath();
                this.ctx.arc(particle.x, particle.y, particle.size * 0.3, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.restore();
        });
    }

    // オーロラエフェクト実装
    drawAuroraEffect(progress, imageX, imageY, imageWidth, imageHeight) {
        const flow = this.motionSettings.auroraFlow;
        const vibrancy = this.motionSettings.auroraVibrancy;
        const height = this.motionSettings.auroraHeight;
        const fadeFactor = this.calculateFadeFactor(progress);
        
        this.ctx.save();
        
        const time = progress * Math.PI * 2;
        const canvasWidth = this.canvas.width;
        const canvasHeight = this.canvas.height;
        
        // オーロラの波を複数層描画
        for (let layer = 0; layer < 4; layer++) {
            const waveHeight = (height * 30) + layer * 20;
            const waveSpeed = flow * 0.1 + layer * 0.02;
            const opacity = (vibrancy / 10) * (0.4 - layer * 0.08) * fadeFactor;
            
            // グラデーションを作成
            const gradient = this.ctx.createLinearGradient(0, 0, 0, waveHeight);
            
            const baseHue = (time * 30 + layer * 60) % 360;
            gradient.addColorStop(0, `hsla(${baseHue}, 80%, 60%, 0)`);
            gradient.addColorStop(0.3, `hsla(${(baseHue + 30) % 360}, 90%, 70%, ${opacity})`);
            gradient.addColorStop(0.7, `hsla(${(baseHue + 60) % 360}, 85%, 65%, ${opacity * 0.8})`);
            gradient.addColorStop(1, `hsla(${(baseHue + 90) % 360}, 80%, 60%, 0)`);
            
            this.ctx.fillStyle = gradient;
            
            // 波の形を描画
            this.ctx.beginPath();
            this.ctx.moveTo(0, canvasHeight);
            
            for (let x = 0; x <= canvasWidth; x += 10) {
                const waveOffset = Math.sin((x / canvasWidth) * Math.PI * 4 + time * waveSpeed) * (waveHeight / 3);
                const y = canvasHeight - waveHeight + waveOffset;
                this.ctx.lineTo(x, y);
            }
            
            this.ctx.lineTo(canvasWidth, canvasHeight);
            this.ctx.closePath();
            this.ctx.fill();
            
            // 追加の波紋効果
            this.ctx.globalCompositeOperation = 'screen';
            for (let i = 0; i < 3; i++) {
                const rippleX = (canvasWidth / 4) * (i + 1);
                const rippleY = canvasHeight - waveHeight / 2;
                const rippleRadius = 50 + Math.sin(time * waveSpeed * 2 + i) * 20;
                
                const rippleGradient = this.ctx.createRadialGradient(
                    rippleX, rippleY, 0,
                    rippleX, rippleY, rippleRadius
                );
                
                rippleGradient.addColorStop(0, `hsla(${(baseHue + i * 40) % 360}, 90%, 80%, ${opacity * 0.5 * fadeFactor})`);
                rippleGradient.addColorStop(0.7, `hsla(${(baseHue + i * 40 + 30) % 360}, 80%, 70%, ${opacity * 0.2 * fadeFactor})`);
                rippleGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
                
                this.ctx.fillStyle = rippleGradient;
                this.ctx.beginPath();
                this.ctx.arc(rippleX, rippleY, rippleRadius, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.globalCompositeOperation = 'source-over';
        }
        
        this.ctx.restore();
    }

    // 動画書き出し開始
    async generateVideo() {
        const format = document.getElementById('formatSelect').value;
        const quality = document.getElementById('qualitySelect').value;
        
        let outputFile = `output.${format}`;
        let ffmpegArgs = [
            '-framerate', '30',
            '-i', 'frame_%04d.png',
            '-c:v', format === 'mp4' ? 'libx264' : 'libvpx-vp9',
            '-pix_fmt', 'yuv420p',
            '-t', this.motionSettings.duration.toString()
        ];

        // 品質設定
        if (quality === 'high') {
            ffmpegArgs.push('-crf', '18');
        } else if (quality === 'medium') {
            ffmpegArgs.push('-crf', '23');
        } else {
            ffmpegArgs.push('-crf', '28');
        }

        ffmpegArgs.push(outputFile);

        await this.ffmpeg.exec(ffmpegArgs);

        this.updateProgress(90, '動画を準備中...');

        // 生成された動画を取得
        const videoData = await this.ffmpeg.readFile(outputFile);
        const videoBlob = new Blob([videoData.buffer], { 
            type: format === 'mp4' ? 'video/mp4' : 'video/webm' 
        });

        // ダウンロードリンクを作成
        const url = URL.createObjectURL(videoBlob);
        const downloadBtn = document.getElementById('downloadVideo');
        downloadBtn.onclick = () => {
            const a = document.createElement('a');
            a.href = url;
            a.download = `generated_video.${format}`;
            a.click();
        };

        this.updateProgress(100, '完了！');
        
        // UIを更新
        document.getElementById('exportProgress').classList.add('hidden');
        document.getElementById('exportComplete').classList.remove('hidden');
        document.getElementById('createNew').classList.remove('hidden');

        // 一時ファイルをクリーンアップ
        const totalFrames = Math.floor(this.motionSettings.duration * 30);
        for (let i = 0; i < totalFrames; i++) {
            const fileName = `frame_${i.toString().padStart(4, '0')}.png`;
            try {
                await this.ffmpeg.deleteFile(fileName);
            } catch (e) {
                // ファイルが存在しない場合は無視
            }
        }
        
        try {
            await this.ffmpeg.deleteFile(outputFile);
        } catch (e) {
            // ファイルが存在しない場合は無視
        }
    }

    updateProgress(percentage, text) {
        document.getElementById('progressBar').style.width = `${percentage}%`;
        document.getElementById('progressText').textContent = text;
    }

    resetAll() {
        // 全ての状態をリセット
        this.currentStep = 1;
        this.uploadedImage = null;
        this.selectedMotion = null;
        this.motionSettings = {
            duration: 5,
            intensity: 5,
            loop: false,
            sparkleSize: 4,
            sparkleOpacity: 4,
            crystalSize: 5,
            crystalOpacity: 4,
            crystalFullscreen: false,
            particleDensity: 5,
            particleSize: 4,
            particleSpeed: 3,
            glowIntensity: 5,
            glowRadius: 4,
            glowColorShift: 3,
            auroraFlow: 5,
            auroraVibrancy: 6,
            auroraHeight: 4
        };
        this.pausePreview();

        // UIをリセット
        document.getElementById('imagePreview').classList.add('hidden');
        document.getElementById('motionSettings').classList.add('hidden');
        document.getElementById('exportProgress').classList.add('hidden');
        document.getElementById('exportComplete').classList.add('hidden');
        document.getElementById('createNew').classList.add('hidden');
        document.getElementById('imageInput').value = '';
        document.getElementById('nextToPreview').disabled = true;
        document.getElementById('nextToPreview').classList.add('opacity-50', 'cursor-not-allowed');

        // モーション選択をリセット
        document.querySelectorAll('.motion-option').forEach(option => {
            option.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50', 'dark:bg-blue-900');
        });

        // スライダーをリセット
        document.getElementById('durationSlider').value = 5;
        document.getElementById('durationValue').textContent = '5秒';
        document.getElementById('intensitySlider').value = 5;
        document.getElementById('intensityValue').textContent = '5';

        this.goToStep(1);
    }
}

// アプリケーションを初期化
document.addEventListener('DOMContentLoaded', () => {
    new VideoGenerator();
});
