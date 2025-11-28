import React, { useState, useEffect, useCallback, useRef } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { MissionBriefing } from './components/MissionBriefing';
import { getMissionCommentary } from './services/geminiService';
import { GameState, ScoreData, HighScore } from './types';

// Utility for formatting currency
const formatCurrency = (cents: number) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
};

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>('MENU');
  const [scoreData, setScoreData] = useState<ScoreData>({ score: 0, level: 1, accuracy: 0 });
  const [briefing, setBriefing] = useState<string>("Welcome, Pilot. Prepare for asteroid field entry.");
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [showControls, setShowControls] = useState(false);
  
  // Economy State
  const [credits, setCredits] = useState<number>(() => {
    const saved = localStorage.getItem('galaxy_defender_credits');
    return saved !== null ? parseInt(saved, 10) : 4; // Default 4 credits ($1)
  });
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // High Score State
  const [highScores, setHighScores] = useState<HighScore[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('galaxy_defender_highscores') || '[]');
    } catch { return []; }
  });
  const [isHighScore, setIsHighScore] = useState(false);
  const [initials, setInitials] = useState('');

  // Audio refs
  const audioContextRef = useRef<AudioContext | null>(null);

  // Persist Data
  useEffect(() => {
    localStorage.setItem('galaxy_defender_credits', credits.toString());
  }, [credits]);

  useEffect(() => {
    localStorage.setItem('galaxy_defender_highscores', JSON.stringify(highScores));
  }, [highScores]);

  const initAudio = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
  }, []);

  const playCoinSound = useCallback(() => {
    const ctx = audioContextRef.current;
    if (!ctx) return;

    const t = ctx.currentTime;

    // 1. Mechanical "Clack" of the coin mechanism
    const mechOsc = ctx.createOscillator();
    const mechGain = ctx.createGain();
    mechOsc.connect(mechGain);
    mechGain.connect(ctx.destination);
    
    mechOsc.type = 'square';
    mechOsc.frequency.setValueAtTime(150, t);
    mechOsc.frequency.exponentialRampToValueAtTime(40, t + 0.08);
    
    mechGain.gain.setValueAtTime(0.1, t);
    mechGain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);
    
    mechOsc.start(t);
    mechOsc.stop(t + 0.1);

    // 2. High pitched metallic "Ping"
    const pingOsc = ctx.createOscillator();
    const pingGain = ctx.createGain();
    pingOsc.connect(pingGain);
    pingGain.connect(ctx.destination);

    pingOsc.type = 'sine';
    pingOsc.frequency.setValueAtTime(2400, t + 0.05);
    
    pingGain.gain.setValueAtTime(0.15, t + 0.05);
    pingGain.gain.exponentialRampToValueAtTime(0.01, t + 0.6);
    
    pingOsc.start(t + 0.05);
    pingOsc.stop(t + 0.6);

    // 3. Second "Bounce"
    const bounceOsc = ctx.createOscillator();
    const bounceGain = ctx.createGain();
    bounceOsc.connect(bounceGain);
    bounceGain.connect(ctx.destination);

    bounceOsc.type = 'sine';
    bounceOsc.frequency.setValueAtTime(2600, t + 0.15);
    
    bounceGain.gain.setValueAtTime(0.1, t + 0.15);
    bounceGain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);
    
    bounceOsc.start(t + 0.15);
    bounceOsc.stop(t + 0.5);

  }, []);

  const handleStartGame = () => {
    if (credits < 1) {
      setShowPaymentModal(true);
      return;
    }
    
    initAudio();
    playCoinSound();

    setCredits(prev => prev - 1);
    setGameState('PLAYING');
    setScoreData({ score: 0, level: 1, accuracy: 0 });
    setIsHighScore(false);
    setInitials('');
    fetchBriefing('START');
  };

  const handleGameOver = (finalScore: number, finalLevel: number, shotsFired: number, shotsHit: number) => {
    const accuracy = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
    const newData = { score: finalScore, level: finalLevel, accuracy };
    setScoreData(newData);
    setGameState('GAMEOVER');
    fetchBriefing('GAMEOVER', newData);

    // Check High Score (Top 5)
    const lowestScore = highScores.length < 5 ? 0 : highScores[highScores.length - 1].score;
    if (finalScore > lowestScore || highScores.length < 5) {
      setIsHighScore(true);
    }
  };

  const submitHighScore = () => {
    if (!initials) return;
    
    const newScore: HighScore = {
      name: initials.toUpperCase().slice(0, 3),
      score: scoreData.score,
      level: scoreData.level,
      date: new Date().toISOString()
    };

    const updatedScores = [...highScores, newScore]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    
    setHighScores(updatedScores);
    setIsHighScore(false);
  };

  const handlePurchase = async () => {
    setIsProcessingPayment(true);
    // Simulate Stripe API delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    setCredits(prev => prev + 25); // 20 + 5 bonus
    setIsProcessingPayment(false);
    setShowPaymentModal(false);
    
    // Play a "Cash Register" style sound for purchase success
    if (audioContextRef.current) {
        initAudio();
        // Simple Cha-ching
        const ctx = audioContextRef.current;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1000, now);
        osc.frequency.linearRampToValueAtTime(2000, now + 0.1);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    }
  };

  const fetchBriefing = async (context: 'START' | 'GAMEOVER', data?: ScoreData) => {
    if (!process.env.API_KEY) return;
    
    setLoadingBriefing(true);
    try {
      const text = await getMissionCommentary(context, data);
      setBriefing(text);
    } catch (e) {
      console.error("Failed to fetch briefing", e);
      setBriefing(context === 'START' 
        ? "Comms link unstable. Proceed with caution." 
        : "Data transmission failed. Good flying, pilot.");
    } finally {
      setLoadingBriefing(false);
    }
  };

  return (
    <div className="relative w-full h-screen bg-black text-green-500 overflow-hidden flex flex-col items-center justify-center font-['Press_Start_2P']">
      
      {/* Background Grid */}
      <div className="absolute inset-0 z-0 opacity-20 pointer-events-none" 
           style={{ 
             backgroundImage: 'linear-gradient(rgba(0, 255, 0, 0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 255, 0, 0.1) 1px, transparent 1px)',
             backgroundSize: '40px 40px'
           }}>
      </div>

      {/* Credit Counter Header */}
      <div className="absolute top-4 right-6 z-20 flex flex-col items-end">
        <div className={`text-sm md:text-xl ${credits === 0 ? 'animate-pulse text-red-500' : 'text-green-400'}`}>
          CREDITS (QUARTERS): {credits}
        </div>
        <button 
          onClick={() => setShowPaymentModal(true)}
          className="text-xs text-yellow-400 hover:text-yellow-200 mt-2 underline cursor-pointer"
        >
          [ BUY CREDITS ]
        </button>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm animate-fade-in">
          <div className="bg-gray-900 border-4 border-green-600 p-8 max-w-md w-full shadow-[0_0_50px_rgba(0,255,0,0.3)] relative">
            <button 
              onClick={() => setShowPaymentModal(false)}
              className="absolute top-2 right-4 text-gray-500 hover:text-white"
            >X</button>
            
            <h2 className="text-2xl text-center text-green-400 mb-6 tracking-widest">ADD CREDITS</h2>
            
            <div className="space-y-4 mb-8">
              <div className="border border-green-800 p-4 bg-black/50 opacity-50 cursor-not-allowed">
                <div className="flex justify-between items-center">
                   <span>4 CREDITS</span>
                   <span>$1.00</span>
                </div>
                <div className="text-xs text-gray-500 mt-1">Single Game Pack</div>
              </div>

              <div className="border-2 border-yellow-500 p-4 bg-green-900/10 cursor-pointer hover:bg-green-900/30 transition-colors"
                   onClick={handlePurchase}>
                <div className="flex justify-between items-center text-yellow-400 mb-1">
                   <span className="text-lg animate-pulse">25 CREDITS</span>
                   <span className="text-lg">$5.00</span>
                </div>
                <div className="text-xs text-green-300">
                  INCLUDES 5 BONUS CREDITS!
                </div>
                <div className="text-[10px] text-gray-400 mt-2 uppercase">
                   Secure Payment via Stripe
                </div>
              </div>
            </div>

            {isProcessingPayment ? (
              <div className="text-center text-green-500 animate-pulse">
                PROCESSING TRANSACTION...
              </div>
            ) : (
               <p className="text-center text-[10px] text-gray-600">
                 *Simulated environment. No actual charge.*
               </p>
            )}
          </div>
        </div>
      )}

      {/* MENU STATE */}
      {gameState === 'MENU' && (
        <>
            {/* Attract Mode Background Canvas - Increased Opacity for Visibility */}
            <div className="absolute inset-0 z-0 opacity-60">
                 <GameCanvas 
                    onGameOver={() => {}} 
                    audioContext={null} 
                    isAttractMode={true} 
                />
            </div>

            <div className="z-10 text-center max-w-3xl px-6 w-full flex flex-col items-center animate-fade-in relative bg-black/40 backdrop-blur-[2px] p-8 border border-green-900/30 rounded-xl">
            <div className="mb-8 flex flex-col items-center">
                <h2 className="text-xl md:text-2xl text-yellow-400 font-bold tracking-widest animate-pulse mb-[-10px] z-10 italic drop-shadow-[0_0_5px_rgba(250,204,21,0.8)]">
                    SUPER
                </h2>
                <h1 className="text-3xl md:text-6xl font-bold tracking-tighter text-green-400 drop-shadow-[0_0_10px_rgba(74,222,128,0.8)]">
                    GALAXY DEFENDER
                </h1>
            </div>
            <h2 className="text-xs md:text-sm mb-8 text-green-600 tracking-[0.2em]">GEMINI SECTOR DEFENSE</h2>
            
            <div className="grid md:grid-cols-2 gap-8 w-full">
                {/* Left Col: Action */}
                <div className="flex flex-col gap-6">
                    <div className="p-4 border border-green-800 bg-black/90 rounded h-full flex flex-col justify-between">
                        <div>
                            <p className="mb-4 text-xs leading-5 text-green-300 min-h-[60px]">
                            {loadingBriefing ? "DECODING TRANSMISSION..." : briefing}
                            </p>
                            
                            <button 
                                onClick={handleStartGame}
                                disabled={credits === 0}
                                className={`w-full py-4 border-2 transition-all duration-200 text-lg font-bold uppercase tracking-widest mb-4
                                    ${credits > 0 
                                        ? 'bg-green-900/20 border-green-500 text-green-400 hover:bg-green-500 hover:text-black hover:shadow-[0_0_20px_rgba(0,255,0,0.6)]' 
                                        : 'bg-gray-900 border-gray-700 text-gray-500 cursor-not-allowed'}`}
                            >
                                {credits > 0 ? 'INSERT COIN' : 'INSERT COIN'}
                            </button>
                            {credits === 0 && (
                                <p className="text-xs text-red-500 animate-pulse mb-4">NO CREDITS REMAINING</p>
                            )}
                        </div>

                        {/* Upgrades Info */}
                        <div className="border-t border-green-900 pt-3 mt-2">
                            <h4 className="text-[10px] text-green-500 mb-3 text-center tracking-widest bg-green-900/20 py-1">- TACTICAL UPGRADES -</h4>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-[10px]">
                                    <div className="text-left">
                                        <div className="text-green-300 font-bold">ORBITAL STATION</div>
                                        <div className="text-gray-500 text-[8px]">PROVIDES COVER FIRE</div>
                                    </div>
                                    <div className="text-yellow-400 border border-yellow-900/50 bg-black px-2 py-1">
                                        5,000 PTS
                                    </div>
                                </div>
                                <div className="flex items-center justify-between text-[10px]">
                                    <div className="text-left">
                                        <div className="text-green-300 font-bold">REAR CANNON</div>
                                        <div className="text-gray-500 text-[8px]">DUAL-FIRE MODE</div>
                                    </div>
                                    <div className="text-fuchsia-400 border border-fuchsia-900/50 bg-black px-2 py-1">
                                        KILL SAUCER
                                    </div>
                                </div>
                                <div className="flex items-center justify-between text-[10px]">
                                    <div className="text-left">
                                        <div className="text-green-300 font-bold">ENERGY SHIELD</div>
                                        <div className="text-gray-500 text-[8px]">60s INVULNERABILITY</div>
                                    </div>
                                    <div className="text-cyan-400 border border-cyan-900/50 bg-black px-2 py-1">
                                        SHOOT CUBE
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="text-center bg-black/90 p-2 rounded border border-green-900/50">
                        <button 
                            onClick={() => setShowControls(!showControls)}
                            className="text-[10px] text-green-700 hover:text-green-400 underline uppercase"
                        >
                            {showControls ? 'Hide Controls' : 'Show Controls'}
                        </button>
                        {showControls && (
                            <div className="mt-2 text-[10px] text-green-500 p-2">
                                <p>↑ THRUST &nbsp; ← → ROTATE</p>
                                <p>SPACE: FIRE &nbsp; ESC: PAUSE</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Col: High Scores */}
                <div className="border border-green-900 bg-black/90 p-4 text-left h-fit rounded">
                    <h3 className="text-center text-green-500 mb-4 border-b border-green-900 pb-2">TOP ACES</h3>
                    {highScores.length === 0 ? (
                        <div className="text-center text-gray-600 text-xs py-8">NO FLIGHT DATA</div>
                    ) : (
                        <table className="w-full text-xs md:text-sm">
                            <thead>
                                <tr className="text-green-700">
                                    <th className="text-left pb-2">RK</th>
                                    <th className="text-left pb-2">PILOT</th>
                                    <th className="text-right pb-2">SCORE</th>
                                </tr>
                            </thead>
                            <tbody>
                                {highScores.map((hs, i) => (
                                    <tr key={i} className="text-green-400">
                                        <td className="py-1 text-green-700">{i + 1}</td>
                                        <td className="py-1">{hs.name}</td>
                                        <td className="py-1 text-right">{hs.score}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
            </div>
        </>
      )}

      {/* GAME CANVAS */}
      {gameState === 'PLAYING' && (
        <GameCanvas 
          onGameOver={handleGameOver} 
          audioContext={audioContextRef.current}
        />
      )}

      {/* GAME OVER STATE */}
      {gameState === 'GAMEOVER' && (
        <div className="z-10 text-center max-w-xl px-6 w-full">
          <h1 className="text-4xl md:text-5xl mb-6 text-red-500 font-bold drop-shadow-[0_0_15px_rgba(239,68,68,0.8)]">
            MISSION FAILED
          </h1>
          
          <div className="flex justify-center gap-4 mb-8 text-sm uppercase">
            <div className="border border-green-800 p-2 min-w-[100px]">
              <div className="text-xs text-gray-500 mb-1">SCORE</div>
              <div className="text-green-400">{scoreData.score}</div>
            </div>
            <div className="border border-green-800 p-2 min-w-[100px]">
              <div className="text-xs text-gray-500 mb-1">WAVE</div>
              <div className="text-green-400">{scoreData.level}</div>
            </div>
            <div className="border border-green-800 p-2 min-w-[100px]">
              <div className="text-xs text-gray-500 mb-1">ACCURACY</div>
              <div className="text-green-400">{scoreData.accuracy}%</div>
            </div>
          </div>

          {/* High Score Entry */}
          {isHighScore && (
            <div className="mb-8 p-4 bg-green-900/20 border border-green-500 animate-pulse-slow">
              <p className="text-yellow-400 mb-2 text-sm">NEW HIGH SCORE RECORD!</p>
              <div className="flex items-center justify-center gap-2">
                <span className="text-xs">ENTER INITIALS:</span>
                <input 
                  autoFocus
                  type="text" 
                  maxLength={3}
                  value={initials}
                  onChange={(e) => setInitials(e.target.value.toUpperCase())}
                  className="bg-black border-b-2 border-green-500 w-16 text-center text-xl tracking-[0.5em] outline-none text-green-400 uppercase"
                />
                <button 
                  onClick={submitHighScore}
                  disabled={initials.length === 0}
                  className="ml-2 px-3 py-1 bg-green-700 text-black text-xs hover:bg-green-500 disabled:opacity-50"
                >
                  SAVE
                </button>
              </div>
            </div>
          )}

          {!isHighScore && (
             <div className="mb-8">
               <MissionBriefing text={briefing} loading={loadingBriefing} />
             </div>
          )}

          <div className="flex flex-col gap-3 items-center">
            <button 
                onClick={handleStartGame}
                disabled={credits === 0}
                className={`px-8 py-3 border-2 text-sm md:text-lg font-bold uppercase tracking-widest min-w-[250px]
                    ${credits > 0 
                        ? 'bg-transparent border-green-500 text-green-500 hover:bg-green-500 hover:text-black' 
                        : 'bg-gray-900 border-gray-700 text-gray-500 cursor-not-allowed'}`}
            >
                {credits > 0 ? 'RE-DEPLOY (1 QUARTER)' : 'INSERT COIN TO CONTINUE'}
            </button>
            
            <button 
                onClick={() => setGameState('MENU')}
                className="text-xs text-green-700 hover:text-green-500"
            >
                RETURN TO BASE
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;