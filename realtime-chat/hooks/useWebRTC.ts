"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

interface UseWebRTCOptions {
  callId: Id<"calls">;
  userId: Id<"users">;
  type: "voice" | "video";
  status: string;
  isCaller: boolean;
  onEnd: () => void;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
    { urls: "stun:stun4.l.google.com:19302" },
    { urls: "stun:openrelay.metered.ca:80" },
    { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
    { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
  ],
  iceCandidatePoolSize: 10,
  bundlePolicy: "max-bundle",
};

export function useWebRTC({ callId, userId, type, status, isCaller, onEnd }: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<Id<"users">, MediaStream>>(new Map());
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>("new");
  const [error, setError] = useState<string | null>(null);

  // Core Peer Connections Map (Mesh N-to-N)
  const pcs = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const processedSignals = useRef<Set<string>>(new Set());
  const isProcessingSignals = useRef(false);
  const makingOffer = useRef<Map<string, boolean>>(new Map());
  const ignoreOffer = useRef<Map<string, boolean>>(new Map());

  const addCallSignal = useMutation(api.calls.addCallSignal);
  const updateCallStatus = useMutation(api.calls.updateCallStatus);
  const callSignals = useQuery(api.calls.getCallSignals, { callId });
  const callDoc = useQuery(api.calls.getActiveCall, { callId });

  // 1. Media Acquisition (One stream for all peers)
  useEffect(() => {
    let isTerminated = false;
    if (status === "ended") return;

    async function startMedia() {
      if (localStreamRef.current || isTerminated) return;
      const shouldHaveMedia = status === "accepted" || (isCaller && status === "outgoing");
      console.log(`[WebRTC] startMedia: Role=${isCaller ? 'Caller' : 'Receiver'}, Status=${status}, Approved=${shouldHaveMedia}`);
      if (!shouldHaveMedia) {
        if (localStreamRef.current) {
          console.log("[WebRTC] Stopping media because shouldHaveMedia is false");
          const stream = localStreamRef.current as MediaStream;
          stream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
          localStreamRef.current = null;
          setLocalStream(null);
        }
        return;
      }

      try {
        console.log("[WebRTC] Mesh: Req Media Devices (Type:", type, ")");
        // Optimizing for lower delay: lower "ideal" resolution and max frame rate
        const constraints: MediaStreamConstraints = {
          audio: {
             echoCancellation: true,
             noiseSuppression: true,
             autoGainControl: true
          },
          video: type === "video" ? { 
             width: { ideal: 640 }, 
             height: { ideal: 480 },
             frameRate: { max: 30 },
             facingMode: "user" 
          } : false
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);

        if (isTerminated) { stream.getTracks().forEach((t: MediaStreamTrack) => t.stop()); return; }
        
        localStreamRef.current = stream;
        setLocalStream(stream);

        // If we are joining as the 2nd..Nth person, we broadcast our presence
        // In this implementation, the "Active Call" doc acts as a trigger
        if (status === "accepted" || (isCaller && status === "outgoing")) {
          console.log("[WebRTC] Mesh: Initializing Presence");
          // For now, we wait for incoming offers or send initial offer if it's 1-to-1
        }
      } catch (err) {
        console.error("[WebRTC] Media Error:", err);
        setError("Camera/Mic denied.");
      }
    }

    startMedia();
    return () => { isTerminated = true; };
  }, [status, type, isCaller]);

  // 2. Peer Management Helper
  const createPeerConnection = (targetUserId: string) => {
    if (pcs.current.has(targetUserId)) return pcs.current.get(targetUserId)!;

    const isActive = status === "accepted" || (isCaller && status === "outgoing");
    if (!isActive) {
      console.warn(`[WebRTC] Blocked PeerConnection creation for ${targetUserId} - Call not active (Status: ${status})`);
      throw new Error("Cannot create PeerConnection - Call not active");
    }

    console.log("[WebRTC] Mesh: Creating Peer for", targetUserId);
    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcs.current.set(targetUserId, pc);

    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      addCallSignal({
        callId,
        userId,
        toUserId: targetUserId as any,
        type: "ice-candidate",
        data: JSON.stringify(candidate),
      });
    };

    pc.ontrack = ({ track, streams }) => {
      console.log("[WebRTC] Mesh: Remote Track Added from", targetUserId, "Kind:", track.kind);
      setRemoteStreams(prev => {
        const next = new Map(prev);
        // Fallback for browsers that don't always provide the full stream array
        const remoteStream = streams[0] || new MediaStream([track]);
        next.set(targetUserId as any, remoteStream);
        return next;
      });
      window.dispatchEvent(new CustomEvent('webrtc-track-added'));
    };

    pc.onconnectionstatechange = () => {
      console.log(`[WebRTC] Mesh: Peer ${targetUserId} state ->`, pc.connectionState);
      if (pc.connectionState === "connected") setConnectionState("connected");
      if (pc.connectionState === "failed") {
        pc.restartIce();
      }
    };

    // Note: Tracks are now added via a separate sync effect for better reliability
    return pc;
  };

  // 2.5 Helper: Consistent Track Ordering
  const syncTracksToPeer = (pc: RTCPeerConnection) => {
    if (!localStreamRef.current) return;
    
    const senders = pc.getSenders();
    const currentTrackIds = new Set(senders.map(s => s.track?.id));
    
    // Always add Audio then Video for consistent m-line order
    const audioTracks = localStreamRef.current.getAudioTracks();
    const videoTracks = localStreamRef.current.getVideoTracks();

    [...audioTracks, ...videoTracks].forEach(track => {
      if (!currentTrackIds.has(track.id)) {
        console.log("[WebRTC] Adding track to PC:", track.kind);
        pc.addTrack(track, localStreamRef.current!);
      }
    });
  };

  // Sync tracks to all active peer connections whenever media changes
  useEffect(() => {
    if (!localStream) return;
    pcs.current.forEach(pc => syncTracksToPeer(pc));
  }, [localStream]);

  // 3. Mesh Signaling Intelligence
  useEffect(() => {
    // IMPORTANT: Only process signals if the call is active for THIS user
    const isActive = status === "accepted" || (isCaller && status === "outgoing");
    if (!isActive) {
      if ((callSignals?.length ?? 0) > 0) {
        console.log(`[WebRTC] Signaling deferred - Status: ${status}, isCaller: ${isCaller}`);
      }
      return;
    }

    if (!localStreamRef.current) {
      console.log("[WebRTC] Signaling deferred - Waiting for local media");
      return;
    }

    async function processSignals() {
      if (!callSignals || isProcessingSignals.current) return;
      isProcessingSignals.current = true;
      const now = new Date().toISOString();
      
      try {
        for (const signal of callSignals) {
          if (processedSignals.current.has(signal._id)) continue;
          
          const fromUserId = signal.userId.toString();
          if (fromUserId === userId.toString()) {
             processedSignals.current.add(signal._id);
             continue;
          }

          console.log(`[WebRTC] Signal Received: ${signal.type} from ${fromUserId} (Current Status: ${status})`);
          
          // Mark as processed IMMEDIATELY
          processedSignals.current.add(signal._id);
          
          const toUserId = (signal as any).toUserId; 

          const isTargeted = toUserId?.toString() === userId.toString();
          const isBroadcast = !toUserId && fromUserId.toString() !== userId.toString();

          if (isTargeted || isBroadcast) {
            const isAuthorized = status === 'accepted' || (isCaller && status === 'outgoing');
            
            // CRITICAL DEFENSIVE GUARD: 
            // If we are the receiver (not the caller), we MUST NOT process any signaling (especially 'offer') 
            // unless the user has physically clicked "Accept" (which sets status to 'accepted').
            // Processing an 'offer' automatically creates an 'answer', which establishes the connection prematurely.
            if (!isAuthorized) {
              if (signal.type === 'offer') {
                console.warn(`[WebRTC] [${now}] AUTO-ACCEPT PREVENTION: Ignored "offer" because call status is "${status}". Waiting for user to click Accept.`);
              } else {
                console.log(`[WebRTC] [${now}] Signaling deferred: Status "${status}" not authorized for signal type "${signal.type}"`);
              }
              continue;
            }

            console.log(`[WebRTC] [${now}] Processing authorized signal: ${signal.type} from ${fromUserId}`);

            console.log(`[WebRTC] Mesh: Proccessing ${signal.type} from ${fromUserId} (Status: ${status})`);
            
            const pc = createPeerConnection(fromUserId);
            console.log(`[WebRTC] Handling ${signal.type} from ${fromUserId}`);
            
            if (signal.type === "presence") {
              // Tie-breaker for group calls: smaller ID initiates
              if (userId.toString() < fromUserId.toString()) {
                 console.log(`[WebRTC] Mesh: Tie-breaker win against ${fromUserId}. Syncing tracks & Negotiating.`);
                 syncTracksToPeer(pc); // Ensure tracks are added before negotiation
                 
                 // Trigger negotiation (modern approach)
                 if (pc.signalingState === "stable") {
                   try {
                     makingOffer.current.set(fromUserId, true);
                     await pc.setLocalDescription();
                     await addCallSignal({
                       callId,
                       userId,
                       toUserId: fromUserId as any,
                       type: "offer",
                       data: JSON.stringify(pc.localDescription)
                     });
                   } catch (err) { console.error("[WebRTC] Presence Offer Error:", err); }
                   finally { makingOffer.current.set(fromUserId, false); }
                 }
              }
              continue;
            }

            const data = JSON.parse(signal.data);

            if (signal.type === "offer") {
              const pc = createPeerConnection(fromUserId.toString());
              const isPolite = userId.toString() < fromUserId.toString();
              const offerCollision = (data.type === "offer") && 
                                    (makingOffer.current.get(fromUserId.toString()) || pc.signalingState !== "stable");

              ignoreOffer.current.set(fromUserId.toString(), !isPolite && offerCollision);
              if (ignoreOffer.current.get(fromUserId.toString())) {
                console.log("[WebRTC] Collision detected. We are impolite. Ignoring offer.");
                continue;
              }

              try {
                if (offerCollision && isPolite) {
                  console.log("[WebRTC] Collision detected. We are polite. Rolling back.");
                  await pc.setLocalDescription({ type: "rollback" });
                }

                await pc.setRemoteDescription(data);
                if (data.type === "offer") {
                  await pc.setLocalDescription(); // Automatic answer creation
                  await addCallSignal({
                    callId,
                    userId,
                    toUserId: fromUserId as any,
                    type: "answer",
                    data: JSON.stringify(pc.localDescription)
                  });
                }
              } catch (err) {
                console.error("[WebRTC] Error processing offer/answer:", err);
              }
            } else if (signal.type === "answer") {
              const pc = createPeerConnection(fromUserId.toString());
              try {
                await pc.setRemoteDescription(data);
              } catch (err) {
                console.error("[WebRTC] Error processing answer:", err);
              }
            } else if (signal.type === "ice-candidate") {
              const pc = createPeerConnection(fromUserId.toString());
              try {
                if (data.candidate) {
                   await pc.addIceCandidate(data);
                }
              } catch (err) {
                if (!ignoreOffer.current.get(fromUserId.toString())) {
                  console.warn("[WebRTC] Error adding ICE candidate:", err);
                }
              }
            }
          }
        }
      } finally {
        isProcessingSignals.current = false;
      }
    }

    processSignals();
  }, [callSignals, !!localStream, status, isCaller]);

  // 4. Discovery & Initial Negotiation
  useEffect(() => {
    if (!localStreamRef.current) return;
    
    // WhatsApp Style: Signaling only starts once the user has accepted or is the caller
    const isActive = status === "accepted" || (isCaller && status === "outgoing");
    if (!isActive) return;

    // A. Broadcast presence so others can discover us
    const broadcastPresence = async () => {
      // Use a custom ID for the presence signal to avoid processing it ourself redundantly
      const presenceKey = `presence-${callId}-${userId}`;
      if (processedSignals.current.has(presenceKey)) return;
      
      console.log("[WebRTC] Mesh: Broadcasting Presence");
      await addCallSignal({
        callId,
        userId,
        type: "presence",
        data: "{}",
      });
      processedSignals.current.add(presenceKey);
    };

    broadcastPresence();

    // B. For 1-to-1 calls, the caller initiates to the singular receiver
    if (isCaller && callDoc?.receiverId && (status === "accepted" || status === "outgoing")) {
      const targetId = callDoc.receiverId.toString();
      console.log("[WebRTC] Mesh: 1-to-1 Ensuring Peer for", targetId);
      const pc = createPeerConnection(targetId);
      syncTracksToPeer(pc);
      
      pc.onnegotiationneeded = async () => {
        try {
          console.log("[WebRTC] Mesh: Negotiation Needed for", targetId);
          makingOffer.current.set(targetId, true);
          await pc.setLocalDescription();
          await addCallSignal({
            callId,
            userId,
            toUserId: targetId as any,
            type: "offer",
            data: JSON.stringify(pc.localDescription)
          });
        } catch (err) {
          console.error("[WebRTC] Negotiation Error:", err);
        } finally {
          makingOffer.current.set(targetId, false);
        }
      };
    }
  }, [status, !!localStream, !!callDoc]);

  const [quality, setQuality] = useState<'low' | 'medium' | 'high'>('high');

  // Helper: Adjust Bitrate for all peers
  const adjustBitrate = async (targetQuality: 'low' | 'medium' | 'high') => {
    const bitrates = { low: 150000, medium: 500000, high: 2000000 }; // bps
    const maxBitrate = bitrates[targetQuality];

    for (const [peerId, pc] of pcs.current.entries()) {
      const senders = pc.getSenders();
      for (const sender of senders) {
        if (sender.track?.kind === "video") {
          try {
            const params = sender.getParameters();
            if (!params.encodings) params.encodings = [{}];
            params.encodings[0].maxBitrate = maxBitrate;
            // Also adjust scaleResolutionDownBy for efficiency
            params.encodings[0].scaleResolutionDownBy = targetQuality === 'low' ? 2 : 1;
            await sender.setParameters(params);
            console.log(`[WebRTC] Adjusted peer ${peerId} to ${targetQuality} quality (${maxBitrate} bps)`);
          } catch (e) {
            console.warn("[WebRTC] Could not adjust bitrate:", e);
          }
        }
      }
    }
    setQuality(targetQuality);
  };

  // 5. Bandwidth Monitoring Loop
  useEffect(() => {
    if (status !== 'accepted' || pcs.current.size === 0) return;

    const interval = setInterval(async () => {
      for (const pc of pcs.current.values()) {
        if (pc.connectionState !== 'connected') continue;
        
        const stats = await pc.getStats();
        stats.forEach(report => {
          if (report.type === 'outbound-rtp' && report.kind === 'video') {
            // Basic adaptation logic based on packet loss if available
            // In a real app, you'd check 'packetsLost' from 'inbound-rtp' on the OTHER side 
            // but for P2P we can monitor local 'retransmittedPacketsSent' or 'framesDropped'
            if (report.framesDropped > 50 && quality !== 'low') adjustBitrate('low');
            else if (report.framesDropped < 10 && quality === 'low') adjustBitrate('medium');
          }
        });
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [status, quality]);

  // Handle call end and cleanup on unmount
  useEffect(() => {
    return () => {
      console.log("[WebRTC] Performing hook cleanup / unmount");
      pcs.current.forEach(pc => {
        pc.close();
        console.log("[WebRTC] PC closed during cleanup");
      });
      pcs.current.clear();
      
      if (localStreamRef.current) {
        const stream = localStreamRef.current as MediaStream;
        stream.getTracks().forEach((t: MediaStreamTrack) => {
          t.stop();
          console.log("[WebRTC] Local track stopped during cleanup");
        });
        localStreamRef.current = null;
        setLocalStream(null);
      }
    };
  }, []); // Run only on mount/unmount

  useEffect(() => {
    if (status === "ended" || status === "rejected") {
      pcs.current.forEach(pc => pc.close());
      pcs.current.clear();
      if (localStreamRef.current) {
        const stream = localStreamRef.current as MediaStream;
        stream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
        localStreamRef.current = null;
        setLocalStream(null);
      }
    }
  }, [status]);

  const toggleMute = () => {
    const track = localStream?.getAudioTracks()[0];
    if (track) track.enabled = !track.enabled;
  };

  const toggleVideo = () => {
    const track = localStream?.getVideoTracks()[0];
    if (track) track.enabled = !track.enabled;
  };

  const switchCamera = async () => {
    // Implementation for mesh: replaceTrack on all active senders
    const videoTrack = localStream?.getVideoTracks()[0];
    if (!videoTrack) return;
    const newFacingMode = videoTrack.getSettings().facingMode === "user" ? "environment" : "user";
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: newFacingMode } });
      const newVideoTrack = newStream.getVideoTracks()[0];
      
      pcs.current.forEach(pc => {
        const sender = pc.getSenders().find(s => s.track?.kind === "video");
        if (sender) sender.replaceTrack(newVideoTrack);
      });

      setLocalStream(new MediaStream([...localStream!.getAudioTracks(), newVideoTrack]));
      videoTrack.stop();
    } catch (err) { console.error(err); }
  };

  const retryConnection = () => {
    pcs.current.forEach(pc => pc.restartIce());
  };

  return { localStream, remoteStreams, connectionState, quality, error, toggleMute, toggleVideo, switchCamera, retryConnection };
}
