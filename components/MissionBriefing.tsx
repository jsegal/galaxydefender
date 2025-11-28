import React from 'react';

interface MissionBriefingProps {
  text: string;
  loading: boolean;
}

export const MissionBriefing: React.FC<MissionBriefingProps> = ({ text, loading }) => {
  return (
    <div className="border border-green-800 bg-black/50 p-6 rounded-lg font-mono text-green-400 min-h-[100px] flex items-center justify-center">
      {loading ? (
        <div className="flex flex-col items-center gap-2">
            <div className="w-2 h-2 bg-green-500 animate-ping rounded-full"></div>
            <span className="text-xs tracking-widest animate-pulse">ESTABLISHING UPLINK...</span>
        </div>
      ) : (
        <p className="text-center leading-relaxed drop-shadow-[0_0_5px_rgba(74,222,128,0.5)]">
            "{text}"
        </p>
      )}
    </div>
  );
};