import { GoogleGenAI } from "@google/genai";
import { ScoreData } from '../types';

let genAI: GoogleGenAI | null = null;

if (process.env.API_KEY) {
  genAI = new GoogleGenAI({ apiKey: process.env.API_KEY });
}

export const getMissionCommentary = async (
  context: 'START' | 'GAMEOVER',
  data?: ScoreData
): Promise<string> => {
  if (!genAI) return "Comms Offline. (API Key missing)";

  let prompt = "";
  
  if (context === 'START') {
    prompt = `You are a sci-fi space mission commander briefing a pilot for the arcade game Galaxy Defender. 
    Be brief, encouraging, but warn of the dangers. 
    Occasional strategic tips: "Orbital Station support available at 5000 points" or "Target Enemy Saucers to salvage Rear Cannons".
    Max 30 words. Style: Retro Sci-Fi / Cyberpunk.`;
  } else {
    prompt = `You are a sarcastic or stoic space mission commander reviewing a failed mission in Galaxy Defender.
    Pilot stats: Score: ${data?.score}, Level Reached: ${data?.level}, Accuracy: ${data?.accuracy}%.
    If accuracy is low (<20%), mock their aim. If score is high (>5000), praise them.
    Max 30 words. Style: Retro Sci-Fi.`;
  }

  try {
    const response = await genAI.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingBudget: 0 } // Speed is key for games
      }
    });

    return response.text || (context === 'START' ? "Systems Ready." : "Mission Failed.");
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Comms interference detected...";
  }
};