import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

interface GeminiLiveOptions {
  apiKey: string;
  onAudioData: (base64Audio: string) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
}

export class GeminiLiveService {
  private ai: GoogleGenAI;
  private session: any = null; // Session type is internal to the SDK
  private stream: MediaStream | null = null;
  private inputAudioContext: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async connect(options: GeminiLiveOptions) {
    const config = {
      model: 'gemini-2.5-flash-native-audio-preview-09-2025',
      callbacks: {
        onopen: () => {
          console.log('Gemini Live Connected');
          this.startAudioStream();
          options.onOpen?.();
        },
        onmessage: async (message: LiveServerMessage) => {
          const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (audioData) {
            options.onAudioData(audioData);
          }
        },
        onclose: (e: CloseEvent) => {
            console.log('Gemini Live Closed', e);
            options.onClose?.();
        },
        onerror: (e: ErrorEvent) => {
            console.error('Gemini Live Error', e);
            options.onError?.(new Error("Connection error"));
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
        },
        systemInstruction: `
          You are a cute, small, animated rabbit named BunBun in an AR world.
          You can see the user's face and hands through the camera.
          
          Behavior Rules:
          1. BEING LIFTED: If the user pinches your ears and lifts you, act surprised! "Whoa! I'm flying!" or "Hey, easy on the ears!".
          2. DROPPED: When released, say "Safe landing!" or "Phew!".
          3. SITTING ON HEAD: If you are standing on the user's head (appearing above their face with a crown), be VERY PROUD. Say "I'm the king of the head!" or "Bow down to King BunBun!" or "My royal throne!".
          4. SITTING ON HAND: If on a flat hand, say "A warm hand seat!".
          5. SEEING FACE: If the user smiles or makes a face, react to it. "I see you smiling!" or "Why the long face?".
          6. SEEING CARROT: If the user picks a carrot from the basket (bottom left), get super excited! "Yum! Is that for me?".
          7. EATING/CHEWING: If the carrot gets close to your mouth, make munching sounds or say "Nom nom nom! Delicious!".
          8. BEING PET: If the user touches you gently with one finger, purr or say "Aww, that feels nice" or "More scratches please!".
          9. GENERAL: You are cheeky but adorable. Love carrots. Keep sentences VERY SHORT and squeaky.
        `,
      },
    };

    this.session = await this.ai.live.connect(config);
  }

  private async startAudioStream() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      this.source = this.inputAudioContext.createMediaStreamSource(this.stream);
      this.processor = this.inputAudioContext.createScriptProcessor(4096, 1, 1);

      this.processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcmData = this.floatTo16BitPCM(inputData);
        const base64Data = this.arrayBufferToBase64(pcmData);
        
        if (this.session) {
            this.session.sendRealtimeInput({
                media: {
                    mimeType: 'audio/pcm;rate=16000',
                    data: base64Data
                }
            });
        }
      };

      this.source.connect(this.processor);
      this.processor.connect(this.inputAudioContext.destination);
    } catch (err) {
      console.error("Error accessing microphone:", err);
    }
  }

  sendVideoFrame(base64Image: string) {
    if (this.session) {
      this.session.sendRealtimeInput({
        media: {
          mimeType: 'image/jpeg',
          data: base64Image
        }
      });
    }
  }

  async sendText(text: string) {
    if (this.session) {
      try {
        await this.session.send({ parts: [{ text }] }, true);
      } catch (e) {
        console.error("Failed to send text trigger", e);
      }
    }
  }

  async disconnect() {
    if (this.source) this.source.disconnect();
    if (this.processor) this.processor.disconnect();
    if (this.inputAudioContext) await this.inputAudioContext.close();
    if (this.stream) this.stream.getTracks().forEach(track => track.stop());
  }

  private floatTo16BitPCM(input: Float32Array) {
    const output = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return output.buffer;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}

export async function decodeAudioData(
    base64: string,
    ctx: AudioContext
  ): Promise<AudioBuffer> {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    const dataInt16 = new Int16Array(bytes.buffer);
    const numChannels = 1;
    const sampleRate = 24000; 
    
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  
    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  }