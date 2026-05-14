"use client";

import React, { useEffect, useState, useRef } from 'react';
import { Phone, PhoneOff, Video, Mic, MicOff, VideoOff, Maximize2, Minimize2, User, Users, UserPlus, RotateCw, Settings, Info, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useWebRTC } from '@/hooks/useWebRTC';
import { Id } from '@/convex/_generated/dataModel';
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { CallSoundManager } from '@/utils/sounds';

interface CallModalProps {
  isOpen: boolean;
  isMinimized: boolean;
  onMinimize: () => void;
  onMaximize: () => void;
  callId: Id<"calls">;
  userId: Id<"users">;
  type: 'voice' | 'video';
  status: 'ringing' | 'accepted' | 'ended' | 'outgoing';
  otherUser: any;
  isCaller: boolean;
  activeCallDoc: any; // The raw Convex document
  allUsers: any[] | undefined;
  onAccept: (isFromButton?: boolean) => void;
  onReject: () => void;
  onEnd: () => void;
}

// Helper component for reliable video rendering
const VideoPlayer = ({ stream, isLocal = false, className = "", objectFit = "cover" }: { stream: MediaStream | null, isLocal?: boolean, className?: string, objectFit?: 'cover' | 'contain' }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
    }
  }, [stream]);

  if (!stream) return (
    <div className={`flex flex-col items-center justify-center bg-white/5 ${className}`}>
      <div className="w-12 h-12 border-4 border-white/10 border-t-white/30 rounded-full animate-spin mb-4"></div>
      <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">Initialising Stream...</p>
    </div>
  );

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={isLocal}
      className={`${className} ${isLocal ? 'scale-x-[-1]' : ''} transition-all duration-700`}
      style={{ objectFit }}
    />
  );
};

// Target-built helper for reliable audio-only playback
const AudioPlayer = ({ stream }: { stream: MediaStream | null }) => {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (audioRef.current && stream) {
      if (audioRef.current.srcObject !== stream) {
        audioRef.current.srcObject = stream;
        // Force play to overcome some browser autoplay policies after user interaction
        audioRef.current.play().catch(err => console.warn("[AudioPlayer] Playback suppressed:", err));
      }
    }
  }, [stream]);

  if (!stream) return null;

  return <audio ref={audioRef} autoPlay playsInline />;
};

export function CallModal({ 
  isOpen, 
  isMinimized,
  onMinimize,
  onMaximize,
  callId, 
  userId, 
  type, 
  status, 
  otherUser, 
  isCaller, 
  activeCallDoc,
  allUsers,
  onAccept, 
  onReject, 
  onEnd 
}: CallModalProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [timer, setTimer] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const soundManager = useRef(new CallSoundManager());
  const updateCallStatus = useMutation(api.calls.updateCallStatus);

  const { 
    localStream, 
    remoteStreams, 
    connectionState,
    quality,
    error, 
    toggleMute, 
    toggleVideo,
    switchCamera,
    retryConnection
  } = useWebRTC({ 
    callId, 
    userId, 
    type, 
    status: statusMessage === 'Call Disconnected' ? 'ended' : status, 
    isCaller, 
    onEnd 
  });

  // Connection Timeout Logic (20 Seconds)
  useEffect(() => {
    let timeout: any;
    if (status === 'accepted' && remoteStreams.size === 0) {
      timeout = setTimeout(() => {
        console.warn("[CallModal] Connection timeout: No remote stream received.");
        setStatusMessage("Call Disconnected");
        setTimeout(() => {
          onEnd();
        }, 3000);
      }, 20000);
    }
    return () => clearTimeout(timeout);
  }, [status, remoteStreams.size, onEnd]);

  console.log(`[CallModal] Render with Status: ${status}, isCaller: ${isCaller}, type: ${type}`);

  // Sound Management
  useEffect(() => {
    if (status === 'ringing' && !isCaller) {
      soundManager.current.playRinging();
    } else if (status === 'outgoing' && isCaller) {
      soundManager.current.playCalling();
    } else {
      soundManager.current.stop();
    }
    return () => soundManager.current.stop();
  }, [status, isCaller]);

  const handleToggleMute = async () => {
    const nextValue = !isMuted;
    console.log(`[CallModal] ${isCaller ? 'Caller' : 'Receiver'} toggling MUTE to ${nextValue}`);
    setIsMuted(nextValue);
    toggleMute();
    const patch: any = { callId };
    if (isCaller) patch.callerMuted = nextValue;
    else patch.receiverMuted = nextValue;
    await updateCallStatus(patch);
  };

  const handleToggleVideo = async () => {
    const nextValue = !isVideoOff;
    console.log(`[CallModal] ${isCaller ? 'Caller' : 'Receiver'} toggling VIDEO to ${nextValue}`);
    setIsVideoOff(nextValue);
    toggleVideo();
    const patch: any = { callId };
    if (isCaller) patch.callerVideoOff = nextValue;
    else patch.receiverVideoOff = nextValue;
    await updateCallStatus(patch);
  };

  useEffect(() => {
    let interval: any;
    if (status === 'accepted' && !statusMessage) {
      interval = setInterval(() => {
        setTimer((prev) => prev + 1);
      }, 1000);
    } else {
      setTimer(0);
    }
    return () => clearInterval(interval);
  }, [status, statusMessage]);

  if (!isOpen) return null;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const remoteCount = remoteStreams.size;
  const isGroup = activeCallDoc?.conversationId && !activeCallDoc?.receiverId;
  const isOneOnOne = !isGroup;

  const isRemoteMuted = isCaller ? activeCallDoc?.receiverMuted : activeCallDoc?.callerMuted;
  const isRemoteVideoOff = isCaller ? activeCallDoc?.receiverVideoOff : activeCallDoc?.callerVideoOff;

  const renderContent = () => {
    if (isMinimized) {
       return (
         <motion.div 
           layoutId="call-modal"
           onClick={onMaximize}
           className="fixed bottom-6 right-6 z-[110] w-64 h-40 bg-[#0c1222]/90 backdrop-blur-2xl border border-white/20 rounded-[2rem] shadow-[0_50px_100px_rgba(0,0,0,0.8)] overflow-hidden cursor-pointer group"
         >
           {type === 'video' && remoteCount > 0 ? (
             <div className="w-full h-full relative">
                <VideoPlayer 
                  stream={Array.from(remoteStreams.values())[0]} 
                  className="w-full h-full" 
                  objectFit="cover"
                />
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                   <Maximize2 className="text-white opacity-0 group-hover:opacity-100 transition-opacity" size={20} />
                </div>
             </div>
           ) : (
             <div className="w-full h-full flex flex-col items-center justify-center p-4 gap-2">
                <div className="relative">
                  <img src={otherUser?.image || 'https://i.pravatar.cc/100'} className="w-12 h-12 rounded-full border border-white/20" />
                  {status === 'accepted' && <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-[#0c1222] flex items-center justify-center"><Mic size={8} className="text-white" /></div>}
                </div>
                <span className="text-[10px] font-black text-white uppercase tracking-widest truncate max-w-full px-2">{otherUser?.name}</span>
                <span className="text-[8px] text-emerald-500 font-bold uppercase tracking-widest">{formatTime(timer)}</span>
             </div>
           )}
         </motion.div>
       );
    }

    return (
      <motion.div 
        layoutId="call-modal"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#070b14] overflow-hidden select-none"
      >
        {/* Blurred Background */}
        <div className="absolute inset-0 z-[-1] opacity-30 blur-[100px] pointer-events-none overflow-hidden">
           <img src={otherUser?.image || 'https://i.pravatar.cc/300'} className="w-full h-full object-cover scale-150" />
        </div>

        {/* Main Content Area */}
        <div className="absolute inset-0 z-0 flex items-center justify-center">
           {statusMessage ? (
              <div className="flex flex-col items-center gap-6 animate-pulse">
                  <PhoneOff size={64} className="text-red-500 mb-4" />
                  <h1 className="text-4xl font-black text-white uppercase tracking-tighter">{statusMessage}</h1>
                  <p className="text-[10px] text-white/30 font-bold uppercase tracking-[0.5em]">Cleaning up connection...</p>
              </div>
           ) : status === 'accepted' ? (
              isOneOnOne ? (
                <div className="w-full h-full relative flex items-center justify-center">
                   {type === 'video' ? (
                      remoteCount > 0 && !isRemoteVideoOff ? (
                        <VideoPlayer 
                          stream={Array.from(remoteStreams.values())[0]} 
                          className="w-full h-full" 
                          objectFit="contain"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-6 bg-[#0a0f1b]">
                           {remoteCount === 0 ? (
                              <div className="flex flex-col items-center gap-8">
                                <div className="relative">
                                  <img src={otherUser?.image || 'https://i.pravatar.cc/300'} className="w-48 h-48 rounded-full border-4 border-emerald-500/20" />
                                  <div className="absolute inset-0 border-2 border-emerald-500 animate-[ping_2s_infinite] rounded-full scale-110"></div>
                                </div>
                                <div className="text-center space-y-3">
                                   <h2 className="text-3xl font-black text-white uppercase tracking-tighter">Waiting for {otherUser?.name}</h2>
                                   <div className="flex items-center justify-center gap-2">
                                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce"></span>
                                   </div>
                                </div>
                              </div>
                           ) : (
                              <>
                                <img src={otherUser?.image || 'https://i.pravatar.cc/300'} className="w-48 h-48 rounded-full border-4 border-white/10 blur-[2px] opacity-30" />
                                <div className="text-center space-y-2">
                                   <h2 className="text-2xl font-black text-white/40 uppercase tracking-tighter">{otherUser?.name}</h2>
                                   <p className="text-[10px] text-white/20 font-bold uppercase tracking-widest">Camera is off</p>
                                </div>
                              </>
                           )}
                        </div>
                      )
                   ) : (
                       <div className="flex flex-col items-center gap-12">
                          <div className="relative group cursor-pointer" onClick={retryConnection}>
                             <motion.div 
                                animate={status === 'accepted' ? { 
                                  scale: [1, 1.03, 1],
                                  boxShadow: [
                                    "0 0 0 0px rgba(16, 185, 129, 0)",
                                    "0 0 0 30px rgba(16, 185, 129, 0.1)",
                                    "0 0 0 0px rgba(16, 185, 129, 0)"
                                  ]
                                } : {}}
                                transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                                className="w-64 h-64 rounded-[5rem] overflow-hidden p-1.5 bg-gradient-to-tr from-emerald-500/50 via-transparent to-indigo-500/50 shadow-[0_50px_100px_rgba(0,0,0,0.8)]"
                             >
                                <div className="w-full h-full rounded-[4.8rem] overflow-hidden bg-[#0a0f1b]">
                                   <img src={otherUser?.image || 'https://i.pravatar.cc/300'} className="w-full h-full object-cover" />
                                </div>
                             </motion.div>
                             
                             {/* Pulsing rings for active voice */}
                             {status === 'accepted' && (
                               <div className="absolute inset-0 z-[-1]">
                                 <div className="absolute inset-x-0 inset-y-0 border border-emerald-500/20 rounded-[5rem] animate-[ping_3s_infinite]"></div>
                                 <div className="absolute inset-x-0 inset-y-0 border border-emerald-500/10 rounded-[5rem] animate-[ping_3s_infinite] [animation-delay:1s]"></div>
                               </div>
                             )}

                             {isMuted && (
                               <div className="absolute -top-4 -right-4 w-12 h-12 bg-red-600 rounded-2xl flex items-center justify-center shadow-2xl border-4 border-[#070b14]">
                                  <MicOff size={20} className="text-white" />
                               </div>
                             )}

                             {/* Reliable Audio Playback for Voice Calls */}
                             {type === 'voice' && remoteCount > 0 && (
                               <AudioPlayer stream={Array.from(remoteStreams.values())[0]} />
                             )}
                          </div>
                          <div className="text-center space-y-4">
                             <div className="flex items-center justify-center gap-3">
                                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                                <span className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.5em]">Voice Connected</span>
                             </div>
                             <h1 className="text-5xl font-black text-white uppercase tracking-tighter drop-shadow-2xl">{otherUser?.name}</h1>
                             <div className="px-6 py-2 bg-white/5 backdrop-blur-2xl border border-white/10 rounded-full inline-block">
                                <span className="text-sm font-bold text-white/40 tracking-[0.2em] font-mono">{formatTime(timer)}</span>
                             </div>
                          </div>
                       </div>
                   )}

                    {(isRemoteMuted) && (
                      <div className="absolute top-12 left-12 flex items-center gap-3 px-5 py-2 bg-red-500/10 backdrop-blur-3xl border border-red-500/20 rounded-full z-[60]">
                         <MicOff size={14} className="text-red-500" />
                         <span className="text-[10px] font-black text-red-500 uppercase tracking-widest">{otherUser?.name} is muted</span>
                      </div>
                    )}
                </div>
              ) : (
                <div className={`grid gap-6 w-full h-full max-w-7xl p-8 ${remoteCount <= 1 ? "grid-cols-1" : remoteCount <= 2 ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-3"}`}>
                    {Array.from(remoteStreams.entries()).map(([peerId, stream]) => {
                      const participantName = allUsers?.find(u => u._id === peerId)?.name || 'Participant';
                      const participantImage = allUsers?.find(u => u._id === peerId)?.image;
                      
                      if (type === 'voice') {
                        return (
                          <motion.div 
                             key={peerId}
                             layout
                             className="relative rounded-[3rem] overflow-hidden bg-white/5 border border-white/10 flex flex-col items-center justify-center p-12 gap-6 group hover:bg-white/[0.08] transition-all"
                          >
                             <div className="relative">
                                <img src={participantImage || 'https://i.pravatar.cc/200'} className="w-32 h-32 rounded-[2.5rem] object-cover" />
                                <div className="absolute -inset-4 border border-emerald-500/20 rounded-[3rem]"></div>
                             </div>
                             <div className="text-center">
                                <h3 className="text-lg font-black text-white uppercase tracking-widest">{participantName}</h3>
                                <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-widest mt-1">Speaking...</p>
                             </div>
                             <div className="absolute bottom-6 right-6">
                                <Mic size={16} className="text-emerald-500" />
                             </div>
                             
                             {/* Reliable Audio Playback for Group Voice Calls */}
                             <AudioPlayer stream={stream} />
                          </motion.div>
                        );
                      }

                      return (
                        <motion.div 
                           key={peerId}
                           layout
                           className="relative rounded-[2.5rem] overflow-hidden bg-white/5 border border-white/10 group aspect-video lg:aspect-auto"
                        >
                           <VideoPlayer 
                             stream={stream} 
                             className="w-full h-full" 
                             objectFit="contain"
                           />
                           <div className="absolute bottom-6 left-6 flex items-center gap-3 bg-black/40 backdrop-blur-2xl px-5 py-2 rounded-full border border-white/10">
                              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                              <span className="text-[10px] font-black text-white uppercase tracking-widest">{participantName}</span>
                           </div>
                        </motion.div>
                      );
                    })}
                </div>
              )
           ) : (
              <div className="flex flex-col items-center gap-12 text-center z-10">
                  <div className="relative">
                     <motion.div 
                        animate={{ scale: [1, 1.05, 1], rotate: status === 'ringing' ? [0, 5, -5, 0] : 0 }}
                        transition={{ repeat: Infinity, duration: 3 }}
                        className="w-64 h-64 rounded-[5rem] overflow-hidden p-1.5 bg-gradient-to-tr from-emerald-500/50 via-transparent to-indigo-500/50 shadow-[0_50px_100px_rgba(0,0,0,0.8)]"
                     >
                        <div className="w-full h-full rounded-[4.8rem] overflow-hidden bg-[#0a0f1b]">
                           <img src={otherUser?.image || 'https://i.pravatar.cc/300'} className="w-full h-full object-cover" />
                        </div>
                     </motion.div>
                     {status === 'ringing' && (
                       <div className="absolute -inset-12 border-2 border-emerald-500/20 rounded-[7rem] animate-[ping_2s_infinite]"></div>
                     )}
                  </div>
                  
                  <div className="space-y-4">
                     <h1 className="text-5xl font-black text-white uppercase tracking-[0.05em] drop-shadow-2xl">{otherUser?.name}</h1>
                     <div className="flex items-center justify-center gap-3">
                        <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_15px_rgba(16,185,129,1)]"></div>
                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.5em]">
                           {status === 'ringing' ? 'Incoming ' + type : 'Calling Mobile...'}
                        </span>
                     </div>
                  </div>
              </div>
           )}
        </div>

        {/* Local Video PiP */}
        {localStream && !statusMessage && type === 'video' && (
           <motion.div 
              layout
              drag={!isMinimized}
              dragConstraints={{ left: -400, right: 400, top: -400, bottom: 400 }}
              dragElastic={0.1}
              className={`absolute z-50 ${status === 'accepted' ? 'top-12 right-12' : 'bottom-32 p-4 bg-transparent border-none shadow-none'} w-44 h-64 overflow-hidden rounded-[2.5rem] flex flex-col group active:scale-95 transition-transform`}
           >
              <div className="w-full h-full rounded-[2.5rem] overflow-hidden border border-white/20 shadow-[0_40px_80px_rgba(0,0,0,0.8)]">
                {!isVideoOff ? (
                   <VideoPlayer 
                    stream={localStream} 
                    isLocal={true} 
                    className="w-full h-full" 
                    objectFit="cover"
                   />
                ) : (
                   <div className="w-full h-full flex items-center justify-center bg-emerald-500/5">
                      <VideoOff size={32} className="text-white/10" />
                   </div>
                )}
              </div>
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/60 to-transparent flex justify-between items-center opacity-0 group-hover:opacity-100 transition-opacity">
                 <span className="text-[9px] font-black text-white/50 uppercase tracking-widest">Your Feed</span>
                 {isMuted && <MicOff size={12} className="text-red-500" />}
              </div>
           </motion.div>
        )}

        {/* Header Controls */}
        <div className="absolute top-10 left-10 right-10 z-[60] flex items-center justify-between pointer-events-none">
           <div className="flex items-center gap-3 pointer-events-auto">
              <button 
                onClick={onMinimize} 
                className="w-14 h-14 bg-white/5 backdrop-blur-2xl border border-white/10 rounded-2xl flex items-center justify-center text-white hover:bg-white/10 transition-all active:scale-90"
              >
                  <Minimize2 size={24} />
              </button>
              
                {/* Low Bandwidth Warning */}
                {quality === 'low' && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 px-3 py-1 bg-yellow-500/20 border border-yellow-500/30 rounded-full"
                  >
                     <Info size={12} className="text-yellow-500" />
                     <span className="text-[8px] font-black text-yellow-500 uppercase tracking-widest">Low Bandwidth - Adjusting Quality</span>
                  </motion.div>
                )}
           </div>
           
           {status === 'accepted' && !statusMessage && (
             <div className="px-6 py-3 bg-white/5 backdrop-blur-2xl border border-white/10 rounded-full flex items-center gap-3">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
                <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em]">{formatTime(timer)}</span>
             </div>
           )}

           <div className="flex items-center gap-3 pointer-events-auto">
              <button className="w-14 h-14 bg-white/5 backdrop-blur-2xl border border-white/10 rounded-2xl flex items-center justify-center text-white hover:bg-white/10 transition-all active:scale-90">
                 <Info size={24} />
              </button>
           </div>
        </div>

        {/* Control Bar */}
        {!statusMessage && (
          <motion.div 
             initial={{ y: 150, opacity: 0 }}
             animate={{ y: 0, opacity: 1 }}
             className="absolute bottom-12 left-1/2 -translate-x-1/2 z-[70] px-4 py-4 bg-[#121b2e]/60 backdrop-blur-3xl border border-white/10 rounded-[3.5rem] flex items-center gap-6 shadow-2xl"
          >
             {status === 'ringing' ? (
                <div className="flex items-center gap-12 px-6">
                   <button 
                     onClick={() => {
                       console.log("[CallModal] UI: Accept Button PHYSICALLY CLICKED");
                       onAccept(true);
                     }} 
                     className="w-20 h-20 bg-emerald-500 rounded-[2.8rem] flex items-center justify-center hover:scale-110 active:scale-90 transition-all shadow-[0_20px_40px_rgba(16,185,129,0.4)]"
                   >
                      {type === 'video' ? <Video size={32} className="text-white" /> : <Phone size={32} className="text-white" />}
                   </button>
                   <button 
                     onClick={() => {
                       console.log("[CallModal] UI: Reject Button PHYSICALLY CLICKED");
                       onReject();
                     }} 
                     className="w-20 h-20 bg-red-600 rounded-[2.8rem] flex items-center justify-center hover:scale-110 active:scale-90 transition-all shadow-[0_20px_40px_rgba(220,38,38,0.4)]"
                   >
                      <PhoneOff size={32} className="text-white" />
                   </button>
                </div>
             ) : (
                <div className="flex items-center gap-5">
                   <button onClick={handleToggleMute} className={`w-16 h-16 rounded-[2.2rem] flex items-center justify-center transition-all ${isMuted ? 'bg-white text-black shadow-xl' : 'bg-white/5 text-white hover:bg-white/10 border border-white/10'}`}>
                      {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
                   </button>
                   
                   {type === 'video' && (
                     <>
                        <button onClick={handleToggleVideo} className={`w-16 h-16 rounded-[2.2rem] flex items-center justify-center transition-all ${isVideoOff ? 'bg-white text-black shadow-xl' : 'bg-white/5 text-white hover:bg-white/10 border border-white/10'}`}>
                           {isVideoOff ? <VideoOff size={24} /> : <Video size={24} />}
                        </button>
                        <button onClick={switchCamera} className="w-16 h-16 bg-white/5 border border-white/10 rounded-[2.2rem] flex items-center justify-center text-white hover:bg-white/10 transition-all active:rotate-180 duration-500">
                           <RotateCw size={24} />
                        </button>
                     </>
                   )}

                   <div className="w-px h-8 bg-white/10 mx-2"></div>
                   <button onClick={onEnd} className="w-18 h-18 bg-red-600 rounded-[2.2rem] flex items-center justify-center hover:scale-110 active:scale-95 transition-all shadow-[0_20px_50px_rgba(220,38,38,0.5)]">
                      <PhoneOff size={28} className="text-white" />
                   </button>
                </div>
             )}
          </motion.div>
        )}
      </motion.div>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && renderContent()}
    </AnimatePresence>
  );
}
