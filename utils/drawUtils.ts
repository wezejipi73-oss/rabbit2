import { Point, RabbitState, Particle, UserMood } from '../types';

export const drawHearts = (
  ctx: CanvasRenderingContext2D,
  particles: Particle[]
) => {
  particles.forEach(p => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = p.life;
    const scale = 1.5 + (1 - p.life) * 1.0; // Increased scale: Start at 1.5x, grow to 2.5x
    ctx.scale(scale, scale);
    
    // Draw Heart or Crumb
    ctx.fillStyle = p.color;
    ctx.beginPath();
    // Check if it's a crumb (simple circle) or heart
    if (p.color === '#f97316') {
        // Crumb
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
    } else {
        // Heart
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-5, -5, -10, 0, 0, 10);
        ctx.bezierCurveTo(10, 0, 5, -5, 0, 0);
    }
    ctx.fill();
    
    ctx.restore();
  });
};

export const drawBasket = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number = 1
) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Basket Back Rim
  ctx.fillStyle = '#78350f'; // Dark wood
  ctx.beginPath();
  ctx.ellipse(0, -20, 40, 10, 0, Math.PI, 0);
  ctx.fill();

  // Carrots inside
  const drawCarrotTop = (ox: number, oy: number, angle: number) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(angle);
      // Body top
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 20, 0, 0, Math.PI * 2); ctx.fill();
      // Leaves
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.ellipse(0, -20, 4, 10, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -20, 4, 10, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
  };

  drawCarrotTop(-20, -25, -0.2);
  drawCarrotTop(0, -30, 0);
  drawCarrotTop(20, -25, 0.2);

  // Basket Body (Trapezoid)
  ctx.fillStyle = '#92400e'; // Amber/Wood
  ctx.beginPath();
  ctx.moveTo(-40, -20);
  ctx.lineTo(40, -20);
  ctx.lineTo(30, 30);
  ctx.lineTo(-30, 30);
  ctx.closePath();
  ctx.fill();

  // Wicker Texture lines
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  // Horizontals
  ctx.beginPath(); ctx.moveTo(-38, -10); ctx.lineTo(38, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(36, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-34, 10); ctx.lineTo(34, 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-32, 20); ctx.lineTo(32, 20); ctx.stroke();
  
  // Verticals
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-20, -20); ctx.lineTo(-15, 30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, -20); ctx.lineTo(15, 30); ctx.stroke();

  // Basket Front Rim
  ctx.fillStyle = '#92400e';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -20, 40, 10, 0, 0, Math.PI); // Front half
  ctx.stroke();

  // Label
  ctx.fillStyle = '#ffedd5';
  ctx.font = 'bold 12px Fredoka';
  ctx.textAlign = 'center';
  ctx.fillText('CARROTS', 0, 10);

  ctx.restore();
};

export const drawCarrot = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  eatenProgress: number = 0,
  isBeingEaten: boolean = false
) => {
  if (eatenProgress >= 1.0) return; // Fully eaten

  ctx.save();
  ctx.translate(x, y);
  
  // Floating animation
  let float = Math.sin(time / 200) * 5;
  
  // Vibration effect if being eaten
  if (isBeingEaten) {
      float += Math.sin(time / 20) * 3;
      const shake = Math.cos(time / 20) * 3;
      ctx.translate(shake, 0);
  }
  
  ctx.translate(0, float);
  ctx.rotate(Math.PI / 4); // Angle the carrot

  // Apply eating effect (Clipping)
  // The carrot spans roughly from Y = -55 (leaves) to Y = 40 (tip)
  // We want to clip from the bottom up.
  // Full height approx 95px.
  ctx.beginPath();
  // Define a clipping rectangle that shrinks from the bottom
  const visibleHeight = 100 * (1 - eatenProgress); 
  // Start well above the leaves (-60) and draw down to visible height
  ctx.rect(-30, -60, 60, visibleHeight);
  ctx.clip();

  // Carrot Body
  ctx.fillStyle = '#f97316'; // Orange
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carrot Details (Lines)
  ctx.strokeStyle = '#c2410c';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(5, -5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(8, 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, 20); ctx.lineTo(4, 25); ctx.stroke();

  // Leaves
  ctx.fillStyle = '#22c55e'; // Green
  ctx.beginPath(); ctx.ellipse(0, -40, 5, 15, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -40, 5, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -40, 5, 15, 0.5, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
};

export const drawRabbit = (
  ctx: CanvasRenderingContext2D,
  position: Point,
  state: RabbitState,
  scale: number = 1,
  time: number = 0,
  lookAt?: Point, // Normalized coordinate (0-1)
  carrotPos?: Point, // Raw coordinate
  userMood: UserMood = UserMood.NEUTRAL
) => {
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.scale(scale, scale);

  const white = '#f8fafc';
  const pink = '#f472b6'; 
  const dark = '#1e293b';
  const shadow = 'rgba(0,0,0,0.2)';
  const gold = '#fbbf24';

  // Calculate distance to carrot for reactions
  let isInterested = false;
  let localLookAt = lookAt;

  // Logic: Interested if IDLE and carrot is visible
  if (carrotPos && (state === RabbitState.IDLE || state === RabbitState.CHEWING || state === RabbitState.ON_HEAD)) {
    const dx = carrotPos.x - position.x;
    const dy = carrotPos.y - position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    // If carrot is within range
    if (dist < 400) {
        isInterested = true;
        // Override lookAt to stare at carrot
        localLookAt = {
            x: (position.x + dx) / ctx.canvas.width,
            y: (position.y + dy) / ctx.canvas.height
        };
    }
  }

  // React to User Mood (Happy = Perk up/Wiggle ears, Sad = Droop)
  const isUserHappy = userMood === UserMood.HAPPY;
  const isUserSad = userMood === UserMood.SAD;

  // Breathing animation (faster if interested or chewing)
  const breathSpeed = (isInterested || state === RabbitState.CHEWING || isUserHappy) ? 150 : 500;
  const breath = Math.sin(time / breathSpeed) * (isInterested || isUserHappy ? 2 : 1); 

  // Eye tracking logic
  let eyeOffsetX = 0;
  let eyeOffsetY = 0;
  if (localLookAt) {
    const rabbitNormX = position.x / ctx.canvas.width;
    const rabbitNormY = position.y / ctx.canvas.height;
    
    // Clamp look direction
    eyeOffsetX = Math.max(-2, Math.min(2, (localLookAt.x - rabbitNormX) * 15));
    eyeOffsetY = Math.max(-2, Math.min(2, (localLookAt.y - rabbitNormY) * 15));
  }

  if (state === RabbitState.IDLE || state === RabbitState.CHEWING || state === RabbitState.ON_HEAD) {
    // === PRONE STATE (Lying down / Eating / On Head) ===
    
    // Shadow
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, 45, 55, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail (wagging fast if interested/chewing or user happy)
    const tailSpeed = (isInterested || state === RabbitState.CHEWING || isUserHappy) ? 50 : 200;
    const tailWag = Math.sin(time / tailSpeed) * 3;
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.arc(0 + tailWag, 40, 15, 0, Math.PI * 2); // Butt/Tail base
    ctx.fill();

    // Body (Loaf shape) - Leans forward if interested or happy
    const lean = (isInterested || isUserHappy) ? 5 : 0;
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.ellipse(0, 20 + breath - lean, 50, 35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Feet (Paws tucked in)
    ctx.fillStyle = white;
    ctx.beginPath(); ctx.ellipse(-25, 50 - lean, 14, 10, 0.2, 0, Math.PI * 2); ctx.fill(); // Back L
    ctx.beginPath(); ctx.ellipse(25, 50 - lean, 14, 10, -0.2, 0, Math.PI * 2); ctx.fill(); // Back R
    
    // Front paws reach slightly if interested/happy
    const reach = (isInterested || isUserHappy) ? 10 : 0;
    ctx.beginPath(); ctx.ellipse(-20, 50 - lean - reach, 12, 8, (isInterested || isUserHappy) ? -0.5 : 0, 0, Math.PI * 2); ctx.fill(); // Front L
    ctx.beginPath(); ctx.ellipse(20, 50 - lean - reach, 12, 8, (isInterested || isUserHappy) ? 0.5 : 0, 0, Math.PI * 2); ctx.fill(); // Front R

    // Head
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.arc(0, -10 + breath + (lean * 2), 38, 0, Math.PI * 2);
    ctx.fill();

    // CHEWING: Cheeks puffing animation
    let cheekScale = 1;
    if (state === RabbitState.CHEWING) {
       // Cheeks pulse in and out quickly
       cheekScale = 1 + Math.sin(time / 80) * 0.2; 
    }

    // Cheeks
    ctx.fillStyle = 'rgba(244, 114, 182, 0.1)';
    ctx.beginPath(); ctx.arc(-20, 0 + breath + (lean*2), 8 * cheekScale, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(20, 0 + breath + (lean*2), 8 * cheekScale, 0, Math.PI*2); ctx.fill();

    // Ears
    // If interested/chewing/Happy, ears perk up. If ON_HEAD, perk up proudly.
    // If SAD, ears droop.
    let baseEarAngle = Math.PI / 6;
    if (isInterested || state === RabbitState.CHEWING || state === RabbitState.ON_HEAD || isUserHappy) {
        baseEarAngle = Math.sin(time / 100) * 0.1; // Very upright and twitching
    } else if (isUserSad) {
        baseEarAngle = Math.PI / 2.5; // Droopy
    }

    const earY = -45 + breath + (lean * 2);

    ctx.fillStyle = white;
    // Left Ear
    ctx.beginPath();
    ctx.ellipse(-25 + (isInterested || isUserHappy ? 10 : 0), earY, 12, 35, -baseEarAngle, 0, Math.PI * 2);
    ctx.fill();
    // Right Ear
    ctx.beginPath();
    ctx.ellipse(25 - (isInterested || isUserHappy ? 10 : 0), earY, 12, 35, baseEarAngle, 0, Math.PI * 2);
    ctx.fill();

    // Inner Ears
    ctx.fillStyle = pink;
    ctx.beginPath(); ctx.ellipse(-25 + (isInterested || isUserHappy ? 10 : 0), earY, 6, 25, -baseEarAngle, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(25 - (isInterested || isUserHappy ? 10 : 0), earY, 6, 25, baseEarAngle, 0, Math.PI * 2); ctx.fill();

    // === CROWN for ON_HEAD State ===
    if (state === RabbitState.ON_HEAD) {
        ctx.save();
        ctx.translate(0, -65 + breath + (lean * 2));
        ctx.rotate(Math.sin(time / 500) * 0.1); // Gentle tilt
        
        // Gold color
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.moveTo(-15, 0);
        ctx.lineTo(-15, -15);
        ctx.lineTo(-8, -5);
        ctx.lineTo(0, -20); // Center point
        ctx.lineTo(8, -5);
        ctx.lineTo(15, -15);
        ctx.lineTo(15, 0);
        ctx.closePath();
        ctx.fill();
        
        // Jewels
        ctx.fillStyle = '#ef4444'; // Red ruby
        ctx.beginPath(); ctx.arc(0, -5, 2, 0, Math.PI*2); ctx.fill();
        
        ctx.restore();
    }

    // Face
    ctx.fillStyle = dark;
    // Eyes
    let isBlinking = false;
    // Happy eyes when chewing OR when ON_HEAD (Proud/Happy) OR User Happy
    if (state === RabbitState.CHEWING) {
         isBlinking = Math.sin(time / 150) > 0; // Rapid blinking/squinting while eating
    } else if (state === RabbitState.ON_HEAD) {
         isBlinking = true; // Always happy eyes when on head
    } else {
         const blinkInterval = (isInterested || isUserHappy) ? 1000 : 2000;
         isBlinking = Math.sin(time / blinkInterval) > 0.98;
    }

    const faceY = -10 + breath + (lean * 2);
    
    // Brows / Expression
    if (isUserSad && !isBlinking) {
        // Concerned Brows
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1.5;
        // / \ shape
        ctx.beginPath(); ctx.moveTo(-18, faceY - 8); ctx.lineTo(-8, faceY - 5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(18, faceY - 8); ctx.lineTo(8, faceY - 5); ctx.stroke();
    }

    if (isBlinking) {
        // Happy closed eyes ^ ^
        ctx.lineWidth = 2;
        ctx.strokeStyle = dark;
        ctx.beginPath(); 
        ctx.moveTo(-18, faceY); ctx.quadraticCurveTo(-13, faceY - 5, -8, faceY); ctx.stroke();
        ctx.moveTo(8, faceY); ctx.quadraticCurveTo(13, faceY - 5, 18, faceY); ctx.stroke();
    } else {
        // Eye White
        ctx.fillStyle = dark;
        ctx.beginPath(); ctx.arc(-13, faceY, (isInterested || isUserHappy) ? 6 : 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(13, faceY, (isInterested || isUserHappy) ? 6 : 5, 0, Math.PI * 2); ctx.fill();
        
        // Highlights (Pupils follow lookAt)
        ctx.fillStyle = 'white';
        ctx.beginPath(); 
        ctx.arc(-13 + eyeOffsetX, faceY - 2 + eyeOffsetY, 2, 0, Math.PI * 2); 
        ctx.fill();
        ctx.beginPath(); 
        ctx.arc(13 + eyeOffsetX, faceY - 2 + eyeOffsetY, 2, 0, Math.PI * 2); 
        ctx.fill();
    }

    // Nose
    // Wiggles very fast if chewing
    const noseWiggleSpeed = state === RabbitState.CHEWING ? 30 : ((isInterested || isUserHappy) ? 50 : 0);
    const noseWiggle = noseWiggleSpeed > 0 ? Math.sin(time / noseWiggleSpeed) * 1 : 0;
    
    ctx.fillStyle = pink;
    ctx.beginPath();
    ctx.arc(0 + noseWiggle, 0 + breath + (lean * 2), 4, 0, Math.PI * 2);
    ctx.fill();
    
    // Whiskers
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.5;
    const whiskerY = 0 + breath + (lean * 2);
    // Whiskers twitch when chewing
    const whiskerTwitch = state === RabbitState.CHEWING ? Math.sin(time / 40) * 2 : 0;

    ctx.beginPath(); ctx.moveTo(5, whiskerY + whiskerTwitch); ctx.lineTo(25, whiskerY - 3 + whiskerTwitch); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, whiskerY + 3 + whiskerTwitch); ctx.lineTo(25, whiskerY + 7 + whiskerTwitch); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, whiskerY + whiskerTwitch); ctx.lineTo(-25, whiskerY - 3 + whiskerTwitch); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, whiskerY + 3 + whiskerTwitch); ctx.lineTo(-25, whiskerY + 7 + whiskerTwitch); ctx.stroke();

    // Mouth 
    // Open if interested, moving if chewing
    const mouthY = whiskerY + 8;
    if (state === RabbitState.CHEWING) {
        // Chewing motion
        const chew = Math.abs(Math.sin(time / 80)) * 5;
        ctx.fillStyle = '#db2777'; // Darker pink for open mouth visual
        ctx.beginPath();
        ctx.ellipse(0, mouthY + chew/2, 4, 3 + chew, 0, 0, Math.PI * 2); // Mouth opening/closing
        ctx.fill();
    } else if (state === RabbitState.ON_HEAD) {
        // Smile
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, mouthY-3, 5, 0.1, Math.PI - 0.1); 
        ctx.stroke();
    } else if (isInterested || isUserHappy) {
        ctx.fillStyle = pink;
        ctx.beginPath();
        ctx.arc(0, mouthY, 3, 0, Math.PI * 2);
        ctx.fill();
    }

  } else {
    // === LIFTED or FALLING STATE (Hanging) ===
    // Physics sway based on movement delta would be ideal, but using time sine wave for now
    const sway = Math.sin(time / 150) * 0.15; // Pendulum sway
    const legWiggle = Math.sin(time / 80) * 8; // Frantic leg wiggle
    const earStretch = 10;

    // Origin (0,0) is the pinch point (between ears)
    
    // Ears (Stretched Upwards at the top)
    ctx.fillStyle = white;
    // Left Ear base (Pinched together)
    ctx.beginPath(); ctx.ellipse(-6, 20, 8, 35 + earStretch, sway * 0.1, 0, Math.PI * 2); ctx.fill();
    // Right Ear base
    ctx.beginPath(); ctx.ellipse(6, 20, 8, 35 + earStretch, sway * 0.1, 0, Math.PI * 2); ctx.fill();
    
    // Inner Ears
    ctx.fillStyle = pink;
    ctx.beginPath(); ctx.ellipse(-6, 20, 4, 25 + earStretch, sway * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, 20, 4, 25 + earStretch, sway * 0.1, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    // Pivot mainly at the head/ears connection
    ctx.rotate(sway);

    // Head (Dangling below ears)
    const headY = 70;
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.arc(0, headY, 35, 0, Math.PI * 2);
    ctx.fill();

    // Cheeks
    ctx.fillStyle = 'rgba(244, 114, 182, 0.2)';
    ctx.beginPath(); ctx.arc(-20, headY+10, 8, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(20, headY+10, 8, 0, Math.PI*2); ctx.fill();

    // Body (Long pear shape due to gravity)
    const bodyY = headY + 45;
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, 32, 50, 0, 0, Math.PI * 2); // Thinner, longer body
    ctx.fill();

    // Arms (Flailing/Surprised) - Upwards because falling
    ctx.beginPath();
    ctx.ellipse(-35, bodyY - 15 - legWiggle*0.5, 10, 25, 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(35, bodyY - 15 + legWiggle*0.5, 10, 25, -0.8, 0, Math.PI * 2);
    ctx.fill();
    // Paws pink
    ctx.fillStyle = pink;
    ctx.beginPath(); ctx.arc(-42, bodyY - 25 - legWiggle*0.5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(42, bodyY - 25 + legWiggle*0.5, 5, 0, Math.PI * 2); ctx.fill();

    // Feet (Dangling and wiggling)
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.ellipse(-15, bodyY + 50 + legWiggle, 12, 22, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(15, bodyY + 50 - legWiggle, 12, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Feet pads
    ctx.fillStyle = pink;
    ctx.beginPath(); ctx.ellipse(-15, bodyY + 55 + legWiggle, 6, 8, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(15, bodyY + 55 - legWiggle, 6, 8, -0.2, 0, Math.PI * 2); ctx.fill();
    // Toe beans
    ctx.fillStyle = pink;
    ctx.beginPath(); ctx.arc(-15, bodyY + 48 + legWiggle, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(15, bodyY + 48 - legWiggle, 2, 0, Math.PI * 2); ctx.fill();


    // Face (Surprised)
    ctx.fillStyle = dark;
    // Eyes (Wide open)
    ctx.beginPath();
    ctx.arc(-12, headY - 5, 6, 0, Math.PI * 2);
    ctx.arc(12, headY - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    // Highlights
    ctx.fillStyle = 'white';
    ctx.beginPath(); ctx.arc(-10 + eyeOffsetX, headY - 7 + eyeOffsetY, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(14 + eyeOffsetX, headY - 7 + eyeOffsetY, 2.5, 0, Math.PI * 2); ctx.fill();

    // Mouth (Small o)
    ctx.fillStyle = pink;
    ctx.beginPath();
    ctx.ellipse(0, headY + 15, 4, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Nose
    ctx.fillStyle = pink;
    ctx.beginPath();
    ctx.arc(0, headY + 5, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
};