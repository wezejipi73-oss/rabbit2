import React, { useEffect, useRef, useState, useCallback } from 'react';
import { HandLandmarker, FaceLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.9/+esm';
import { initializeHandLandmarker, initializeFaceLandmarker } from './services/vision';
import { GeminiLiveService, decodeAudioData } from './services/gemini';
import { drawRabbit, drawCarrot, drawHearts, drawBasket } from './utils/drawUtils';
import { RabbitState, Point, Particle, UserMood } from './types';

// Constants for physics/interaction
const PINCH_THRESHOLD = 0.08; // Normalized distance
const DEFAULT_RABBIT_POS = { x: 0.5, y: 0.85 }; // Normalized coordinates (center bottom)
const GRAVITY = 1.5;
const TERMINAL_VELOCITY = 25;
const FEEDING_DISTANCE_START = 100; // Pixels to start eating
const FEEDING_DISTANCE_STOP = 130;  // Pixels to stop eating (Hysteresis)
const PETTING_DISTANCE = 80; // Pixels
const CARROT_EAT_DURATION = 5000; // 5 seconds to eat a carrot
const BASKET_RADIUS = 70; // Pixel radius for checking basket hits

interface Platform {
  xMin: number;
  xMax: number;
  y: number;
  type: 'FLOOR' | 'HEAD' | 'HAND';
}

const App: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisionReady, setIsVisionReady] = useState(false);
  const [isGeminiConnected, setIsGeminiConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mutable state for animation loop to avoid re-renders
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const requestRef = useRef<number>();
  const lastFrameTimeRef = useRef<number>(0);
  
  // Physics state
  const rabbitRef = useRef({
    pos: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    state: RabbitState.IDLE,
    groundY: 0
  });

  // Carrot state
  const carrotProgressRef = useRef<number>(0); // 0 to 1

  // Particles state (Hearts & Crumbs)
  const particlesRef = useRef<Particle[]>([]);

  // User face tracking
  const userFacePosRef = useRef<Point | undefined>(undefined);
  const userMoodRef = useRef<UserMood>(UserMood.NEUTRAL);
  const lastSmileReactionTimeRef = useRef<number>(0);

  const geminiServiceRef = useRef<GeminiLiveService | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const nextAudioStartTimeRef = useRef<number>(0);
  const lastVideoSendTime = useRef<number>(0);

  // Initialize Vision (MediaPipe)
  useEffect(() => {
    const init = async () => {
      try {
        const [hand, face] = await Promise.all([
            initializeHandLandmarker(),
            initializeFaceLandmarker()
        ]);
        
        handLandmarkerRef.current = hand;
        faceLandmarkerRef.current = face;
        setIsVisionReady(true);
        setupCamera();
      } catch (e) {
        console.error(e);
        setError("Failed to load vision models.");
      }
    };
    init();
    return () => {
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  // Setup Camera
  const setupCamera = async () => {
    if (!videoRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        },
        audio: false, // We handle audio separately for Gemini
      });
      videoRef.current.srcObject = stream;
      videoRef.current.addEventListener('loadeddata', predictWebcam);
    } catch (e) {
      setError("Camera permission denied or not available.");
    }
  };

  // Main Animation Loop
  const predictWebcam = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !handLandmarkerRef.current || !faceLandmarkerRef.current) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;

    // Handle canvas resizing
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      // Initialize Rabbit Pos if first run
      if (rabbitRef.current.groundY === 0) {
        rabbitRef.current.pos = {
            x: video.videoWidth * DEFAULT_RABBIT_POS.x,
            y: video.videoHeight * DEFAULT_RABBIT_POS.y
        };
        rabbitRef.current.groundY = video.videoHeight * DEFAULT_RABBIT_POS.y;
      }
    }

    const startTimeMs = performance.now();
    // Calculate delta time
    let deltaTime = lastFrameTimeRef.current ? startTimeMs - lastFrameTimeRef.current : 0;
    // Cap delta time to prevent huge jumps (e.g., if tab was inactive)
    if (deltaTime > 100) deltaTime = 100;
    lastFrameTimeRef.current = startTimeMs;

    let handResults = null;
    let faceResults = null;
    
    if (video.currentTime > 0) {
        handResults = handLandmarkerRef.current.detectForVideo(video, startTimeMs);
        faceResults = faceLandmarkerRef.current.detectForVideo(video, startTimeMs);
    }

    // --- Process Platforms & Interaction Data ---
    const platforms: Platform[] = [];
    
    // 1. Floor Platform (Fixed)
    platforms.push({
      xMin: 0,
      xMax: canvas.width,
      y: rabbitRef.current.groundY,
      type: 'FLOOR'
    });

    // 2. Face Platform (Head) & Emotion Detection
    if (faceResults && faceResults.faceLandmarks && faceResults.faceLandmarks.length > 0) {
        const faceLm = faceResults.faceLandmarks[0];
        // Landmark 1: Nose tip
        const nose = faceLm[1];
        userFacePosRef.current = { x: nose.x, y: nose.y };

        // Landmark 10: Top of forehead
        // Landmark 234: Right Cheekbone/Ear area
        // Landmark 454: Left Cheekbone/Ear area
        const topHead = faceLm[10];
        const rightSide = faceLm[234];
        const leftSide = faceLm[454];

        if (topHead && rightSide && leftSide) {
          // Adjust y slightly up so rabbit sits ON TOP of hair/head
          const headY = topHead.y * canvas.height - 20; 
          const minX = rightSide.x * canvas.width;
          const maxX = leftSide.x * canvas.width;
          
          platforms.push({
            xMin: Math.min(minX, maxX), // Handle mirror potential
            xMax: Math.max(minX, maxX),
            y: headY,
            type: 'HEAD'
          });
        }

        // Emotion Detection via Blendshapes
        if (faceResults.faceBlendshapes && faceResults.faceBlendshapes.length > 0) {
          const categories = faceResults.faceBlendshapes[0].categories;
          
          // Helper to get score
          const getScore = (name: string) => categories.find(c => c.categoryName === name)?.score || 0;
          
          const smileLeft = getScore('mouthSmileLeft');
          const smileRight = getScore('mouthSmileRight');
          const avgSmile = (smileLeft + smileRight) / 2;

          const frownLeft = getScore('mouthFrownLeft');
          const frownRight = getScore('mouthFrownRight');
          const avgFrown = (frownLeft + frownRight) / 2;
          
          // Debug mood logic
          if (avgSmile > 0.4) {
            userMoodRef.current = UserMood.HAPPY;
            // Trigger Voice Reaction if cooldown passed
            const now = performance.now();
            if (now - lastSmileReactionTimeRef.current > 8000 && isGeminiConnected && geminiServiceRef.current) {
                geminiServiceRef.current.sendText("The user is smiling at you! Say something happy like 'Yay smiles!' or 'I see those teeth!'");
                lastSmileReactionTimeRef.current = now;
            }
          } else if (avgFrown > 0.3) {
            userMoodRef.current = UserMood.SAD;
          } else {
            userMoodRef.current = UserMood.NEUTRAL;
          }
        }
    } else {
        userFacePosRef.current = undefined;
        userMoodRef.current = UserMood.NEUTRAL;
    }

    // 3. Hand Platforms & Pinch Detection
    let liftPinchPoint: Point | null = null;
    let carrotPoint: Point | null = null;
    let isPetting = false;

    // Calculate Basket Position
    // The canvas is mirrored via CSS `scale-x-[-1]`. 
    // Code `x=0` is Visual Right. Code `x=Width` is Visual Left.
    // We want the basket on the Visual Left (User's Left Hand Side).
    // So we place it at x ≈ canvas.width.
    const basketPos = { x: canvas.width - 120, y: canvas.height - 80 };
    
    if (handResults && handResults.landmarks) {
      for (const landmarks of handResults.landmarks) {
        const indexTip = landmarks[8];
        const thumbTip = landmarks[4];
        
        // Calculate pinch distance
        const dx = indexTip.x - thumbTip.x;
        const dy = indexTip.y - thumbTip.y;
        const pinchDistance = Math.sqrt(dx*dx + dy*dy);

        // Screen coords
        const indexX = indexTip.x * canvas.width;
        const indexY = indexTip.y * canvas.height;
        const handX = ((indexTip.x + thumbTip.x) / 2) * canvas.width;
        const handY = ((indexTip.y + thumbTip.y) / 2) * canvas.height;

        if (pinchDistance < PINCH_THRESHOLD) {
            // Pinch Detected
            const rabbit = rabbitRef.current;
            const rabbitEarX = rabbit.pos.x;
            const rabbitEarY = rabbit.pos.y - 60;
            const distToRabbit = Math.sqrt(
                Math.pow(handX - rabbitEarX, 2) + 
                Math.pow(handY - rabbitEarY, 2)
            );

            if (distToRabbit < 80) {
                // Pinching rabbit ears
                liftPinchPoint = { x: handX, y: handY };
            }
            // Note: Carrot logic is handled in the persistence block below to manage 'holding' state
        } else {
            // No Pinch -> Treat as Platform (Flat Hand) or Petting
            
            // Platform Logic
            // Find top of hand (min Y)
            let minY = Infinity;
            let minX = Infinity;
            let maxX = -Infinity;
            
            for (const lm of landmarks) {
              const lx = lm.x * canvas.width;
              const ly = lm.y * canvas.height;
              if (ly < minY) minY = ly;
              if (lx < minX) minX = lx;
              if (lx > maxX) maxX = lx;
            }
            
            // Add Hand Platform
            platforms.push({
              xMin: minX,
              xMax: maxX,
              y: minY - 10, // Slightly above hand
              type: 'HAND'
            });

            // Petting Logic
            const rabbit = rabbitRef.current;
            const distToIndex = Math.sqrt(
                Math.pow(indexX - rabbit.pos.x, 2) + 
                Math.pow(indexY - rabbit.pos.y, 2)
            );

            if (distToIndex < PETTING_DISTANCE && rabbit.state !== RabbitState.LIFTED && rabbit.state !== RabbitState.FALLING) {
                isPetting = true;
                if (Math.random() < 0.2) { 
                    particlesRef.current.push({
                        x: rabbit.pos.x + (Math.random() - 0.5) * 60,
                        y: rabbit.pos.y - 20,
                        vx: (Math.random() - 0.5) * 2,
                        vy: -2 - Math.random() * 2,
                        life: 1.0,
                        color: Math.random() > 0.5 ? '#f472b6' : '#fb7185'
                    });
                }
            }
        }
      }
    }
    
    // --- Persistence Logic for Carrot ---
    // We check if we are pinching near the basket OR if we were already holding a carrot
    const persistentState = rabbitRef.current as any;
    if (typeof persistentState.isHoldingCarrot === 'undefined') persistentState.isHoldingCarrot = false;

    // Re-evaluate hand pinch for carrot logic with persistence
    let foundCarrotHand = false;
    if (handResults && handResults.landmarks) {
        for (const landmarks of handResults.landmarks) {
            const indexTip = landmarks[8];
            const thumbTip = landmarks[4];
            const dx = indexTip.x - thumbTip.x;
            const dy = indexTip.y - thumbTip.y;
            const pinchDistance = Math.sqrt(dx*dx + dy*dy);
            const handX = ((indexTip.x + thumbTip.x) / 2) * canvas.width;
            const handY = ((indexTip.y + thumbTip.y) / 2) * canvas.height;
            
            // Re-calculate dist to rabbit to ensure we aren't lifting it
            const distToRabbit = Math.sqrt(Math.pow(handX - rabbitRef.current.pos.x, 2) + Math.pow(handY - rabbitRef.current.pos.y - 60, 2));

            if (pinchDistance < PINCH_THRESHOLD && distToRabbit >= 80) {
                 // Check Basket
                 const distToBasket = Math.sqrt(Math.pow(handX - basketPos.x, 2) + Math.pow(handY - basketPos.y, 2));
                 
                 if (distToBasket < BASKET_RADIUS) {
                     // Grabbing from basket
                     persistentState.isHoldingCarrot = true;
                     carrotPoint = { x: handX, y: handY };
                     foundCarrotHand = true;
                     break; // Found hand holding carrot
                 } else if (persistentState.isHoldingCarrot) {
                     // Already holding, keep holding
                     carrotPoint = { x: handX, y: handY };
                     foundCarrotHand = true;
                     break; 
                 }
            }
        }
    }
    
    // If no hand found pinching relevant to carrot, lose the carrot
    if (!foundCarrotHand) {
        persistentState.isHoldingCarrot = false;
        carrotProgressRef.current = 0;
        carrotPoint = null;
    }

    // --- Rendering ---
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Draw Basket
    drawBasket(ctx, basketPos.x, basketPos.y);

    // Draw pinch indicator
    if (liftPinchPoint) {
       ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
       ctx.beginPath();
       ctx.arc(liftPinchPoint.x, liftPinchPoint.y, 15, 0, Math.PI * 2);
       ctx.fill();
    }
    
    // --- Physics & State Update ---
    const rabbit = rabbitRef.current;

    if (liftPinchPoint) {
        // LIFTED State
        rabbit.state = RabbitState.LIFTED;
        rabbit.velocity = { x: 0, y: 0 };
        // Smooth follow
        const lerpFactor = 0.3;
        rabbit.pos.x += (liftPinchPoint.x - rabbit.pos.x) * lerpFactor;
        rabbit.pos.y += (liftPinchPoint.y - rabbit.pos.y) * lerpFactor;
    } else {
        // IDLE, CHEWING, FALLING or ON_HEAD
        
        // Check if supported by a platform
        let currentPlatform: Platform | null = null;
        
        // Sort platforms by height (highest first / lowest Y value) to land on the top-most one
        platforms.sort((a, b) => a.y - b.y);

        // Calculate potential next position
        let nextY = rabbit.pos.y + rabbit.velocity.y + (rabbit.state === RabbitState.FALLING ? 0 : GRAVITY); 

        // If currently supported, check if still supported
        let supported = false;
        
        // Find a platform to land on
        // We look for a platform that is below (or at) the rabbit's feet
        for (const plat of platforms) {
            // Check X bounds
            if (rabbit.pos.x >= plat.xMin && rabbit.pos.x <= plat.xMax) {
                // Check Y bounds (Collision)
                // If rabbit is slightly above or just crossing the platform
                // Tolerance of 15px
                const distToPlat = plat.y - rabbit.pos.y;
                if (distToPlat >= -10 && distToPlat <= TERMINAL_VELOCITY + 10) {
                     // Landed
                     rabbit.pos.y = plat.y;
                     rabbit.velocity.y = 0;
                     supported = true;
                     currentPlatform = plat;
                     break; 
                }
            }
        }

        if (supported && currentPlatform) {
            // State management when supported
            if (rabbit.state === RabbitState.FALLING || rabbit.state === RabbitState.LIFTED) {
                 // Just landed
                 rabbit.state = currentPlatform.type === 'HEAD' ? RabbitState.ON_HEAD : RabbitState.IDLE;
            } else if (rabbit.state === RabbitState.IDLE && currentPlatform.type === 'HEAD') {
                rabbit.state = RabbitState.ON_HEAD;
            } else if (rabbit.state === RabbitState.ON_HEAD && currentPlatform.type !== 'HEAD') {
                rabbit.state = RabbitState.IDLE;
            }
        } else {
            // Not supported -> Fall
            rabbit.state = RabbitState.FALLING;
            rabbit.velocity.y += GRAVITY;
            if (rabbit.velocity.y > TERMINAL_VELOCITY) rabbit.velocity.y = TERMINAL_VELOCITY;
            rabbit.pos.y += rabbit.velocity.y;
        }

        // --- Feeding Logic ---
        if ((rabbit.state === RabbitState.IDLE || rabbit.state === RabbitState.ON_HEAD || rabbit.state === RabbitState.CHEWING) && carrotPoint) {
             const distToCarrot = Math.sqrt(
                Math.pow(carrotPoint.x - rabbit.pos.x, 2) + 
                Math.pow(carrotPoint.y - rabbit.pos.y, 2)
            );

            // Hysteresis: Easier to stay eating than to start eating
            const threshold = rabbit.state === RabbitState.CHEWING ? FEEDING_DISTANCE_STOP : FEEDING_DISTANCE_START;

            if (distToCarrot < threshold) {
                rabbit.state = RabbitState.CHEWING;
                // Increment eaten progress
                carrotProgressRef.current += deltaTime / CARROT_EAT_DURATION;
                
                // ADDED: Crumb particles when chewing - frequent burst
                if (Math.random() < 0.4) { // Increased spawn chance
                    particlesRef.current.push({
                        x: rabbit.pos.x + (Math.random() - 0.5) * 20,
                        y: rabbit.pos.y + 5, // Near mouth
                        vx: (Math.random() - 0.5) * 4,
                        vy: 2 + Math.random() * 3, // Fall down
                        life: 0.6 + Math.random() * 0.4,
                        color: '#f97316' // Carrot orange
                    });
                }

                if (carrotProgressRef.current >= 1.0) {
                    carrotProgressRef.current = 1.0;
                    rabbit.state = currentPlatform?.type === 'HEAD' ? RabbitState.ON_HEAD : RabbitState.IDLE;
                    persistentState.isHoldingCarrot = false; // Ate it
                    carrotPoint = null;
                }
            } else {
                if (rabbit.state === RabbitState.CHEWING) {
                    rabbit.state = currentPlatform?.type === 'HEAD' ? RabbitState.ON_HEAD : RabbitState.IDLE;
                }
            }
        } else if (rabbit.state === RabbitState.CHEWING && !carrotPoint) {
             rabbit.state = currentPlatform?.type === 'HEAD' ? RabbitState.ON_HEAD : RabbitState.IDLE;
        }
    }

    // Update Particles
    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.02;
        if (p.life <= 0) particlesRef.current.splice(i, 1);
    }
    
    // Draw Rabbit
    const effectiveCarrotPoint = (carrotPoint && carrotProgressRef.current < 1.0) ? carrotPoint : undefined;
    drawRabbit(ctx, rabbit.pos, rabbit.state, 1.2, startTimeMs, userFacePosRef.current, effectiveCarrotPoint, userMoodRef.current);
    
    // Draw Particles (Hearts & Crumbs)
    drawHearts(ctx, particlesRef.current);

    // Draw Carrot
    if (carrotPoint && carrotProgressRef.current < 1.0) {
        // Pass rabbit state to drawCarrot to animate vibration if chewing
        drawCarrot(ctx, carrotPoint.x, carrotPoint.y, startTimeMs, carrotProgressRef.current, rabbit.state === RabbitState.CHEWING);
    }

    // Gemini Video
    if (isGeminiConnected && geminiServiceRef.current) {
        const now = performance.now();
        if (now - lastVideoSendTime.current > 1000) {
            const base64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
            geminiServiceRef.current.sendVideoFrame(base64);
            lastVideoSendTime.current = now;
        }
    }

    requestRef.current = requestAnimationFrame(predictWebcam);
  }, [isGeminiConnected]);

  // Connect Gemini
  const handleConnectGemini = async () => {
    if (!process.env.API_KEY) {
        alert("Please set process.env.API_KEY.");
        return;
    }
    
    try {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({sampleRate: 24000});
        geminiServiceRef.current = new GeminiLiveService(process.env.API_KEY);
        
        await geminiServiceRef.current.connect({
            apiKey: process.env.API_KEY,
            onOpen: () => setIsGeminiConnected(true),
            onClose: () => setIsGeminiConnected(false),
            onError: (err) => setError(err.message),
            onAudioData: async (base64Audio) => {
                if (!audioContextRef.current) return;
                const ctx = audioContextRef.current;
                const buffer = await decodeAudioData(base64Audio, ctx);
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                const now = ctx.currentTime;
                const startTime = Math.max(now, nextAudioStartTimeRef.current);
                source.start(startTime);
                nextAudioStartTimeRef.current = startTime + buffer.duration;
            }
        });
    } catch (e) {
        console.error(e);
        setError("Connection failed. Please try again.");
    }
  };

  return (
    <div className="relative w-screen h-screen bg-black flex flex-col items-center justify-center overflow-hidden">
      
      {/* PiP Camera */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-1 opacity-90 pointer-events-none">
          <div className="text-[10px] text-white/70 font-mono uppercase tracking-widest mr-1">Camera Feed</div>
          <div className="relative rounded-lg overflow-hidden border-2 border-white/20 shadow-2xl">
              <video 
                ref={videoRef} 
                className="w-32 md:w-48 bg-black/50 transform scale-x-[-1]" 
                autoPlay 
                playsInline 
                muted 
              />
              <div className="absolute top-2 left-2 flex items-center gap-1.5 px-1.5 py-0.5 bg-red-500/80 rounded-sm">
                  <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></div>
                  <span className="text-[8px] font-bold text-white tracking-wider">LIVE</span>
              </div>
          </div>
      </div>
      
      {/* AR Canvas */}
      <canvas 
        ref={canvasRef} 
        className="absolute top-0 left-0 w-full h-full object-cover transform scale-x-[-1]"
      />

      {/* UI Overlay */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-4 pointer-events-none">
        <div className="bg-white/10 backdrop-blur-md p-4 rounded-xl border border-white/20 shadow-xl max-w-xs pointer-events-auto">
          <h1 className="text-2xl font-bold text-pink-300 mb-2 drop-shadow-md">BunnyLift AR 🐰</h1>
          <p className="text-sm text-slate-100 mb-4 font-semibold drop-shadow">
            1. Pinch 👌 to lift me<br/>
            2. Pinch the <span className="text-orange-400">basket</span> to get carrots 🥕<br/>
            3. Touch with 👆 to pet me!<br/>
            4. I can sit on your <span className="text-blue-300">head or hand</span>!<br/>
            5. Smile at me! 😊
          </p>
          
          <div className="flex flex-col gap-2">
            {!isVisionReady && <div className="text-yellow-400 text-sm animate-pulse">Loading AI Models...</div>}
            {error && <div className="text-red-400 text-sm font-bold bg-black/50 p-2 rounded">{error}</div>}
            
            {!isGeminiConnected ? (
               <button 
               onClick={handleConnectGemini}
               disabled={!isVisionReady}
               className={`px-4 py-2 rounded-lg font-bold transition-all shadow-lg ${
                   isVisionReady 
                   ? 'bg-pink-500 hover:bg-pink-600 text-white hover:shadow-pink-500/50 hover:scale-105' 
                   : 'bg-slate-700 text-slate-400 cursor-not-allowed'
               }`}
             >
               {isVisionReady ? 'Talk to BunBun 🎙️' : 'Initializing...'}
             </button>
            ) : (
                <div className="flex items-center gap-2 text-green-300 font-bold bg-green-900/40 p-2 rounded-lg border border-green-500/30 backdrop-blur-sm">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                    </span>
                    Listening...
                </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;