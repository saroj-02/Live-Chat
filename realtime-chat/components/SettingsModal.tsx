"use client"

import React, { useState, useRef } from 'react';
import { X, User, Bell, Shield, Smartphone, HelpCircle, LogOut, Camera, ChevronRight, Sun, Moon, Check, Edit2, Loader2, Mail } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '@/components/ui/ThemeProvider';
import { SignOutButton, useUser, useClerk } from '@clerk/nextjs';
import { useMutation } from 'convex/react';
import { api } from '@/convex/_generated/api';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: any;
}

type SettingsTab = 'profile' | 'privacy' | 'notifications' | 'storage' | 'appearance' | 'help';

export function SettingsModal({ isOpen, onClose, currentUser }: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const { theme, setTheme } = useTheme();
  const { user: clerkUser, isLoaded: isClerkLoaded } = useUser();
  
  // Mutations
  const updateProfile = useMutation(api.users.updateProfile);
  const generateUploadUrl = useMutation(api.users.generateUploadUrl);
  const updateProfileImage = useMutation(api.users.updateProfileImage);

  // Editing State
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  
  // Verification State (OTP)
  const [isVerifying, setIsVerifying] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [pendingResource, setPendingResource] = useState<any>(null); // For Clerk email/phone resource

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { openUserProfile } = useClerk();



  const handleStartEdit = (field: string, value: string) => {
    setEditingField(field);
    setEditValue(value || '');
    setVerificationError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingField || !currentUser?.clerkId || !isClerkLoaded || !clerkUser) return;
    setIsUpdating(true);
    setVerificationError(null);

    try {
      // 1. ALWAYS update Convex first for immediate feedback in the app
      const convexUpdate: any = { clerkId: currentUser.clerkId, [editingField]: editValue };
      await updateProfile(convexUpdate);

      // 2. Handle Clerk Sync (Best effort for security-sensitive fields)
      if (editingField === 'name') {
        const nameParts = editValue.trim().split(/\s+/);
        const firstName = nameParts[0] || "";
        const lastName = nameParts.slice(1).join(' ') || undefined;

        try {
          await clerkUser.update({ firstName, lastName });
          setEditingField(null);
        } catch (clerkErr: any) {
          console.warn('Clerk name sync notice (non-blocking):', clerkErr.message);
          if (clerkErr.errors?.[0]?.code === 'session_reverification_required' || clerkErr.message?.includes('additional verification')) {
            setVerificationError("Clerk sync requires verification. Note: Saved locally to CHAT.");
            setTimeout(() => openUserProfile(), 2000);
          } else {
            setVerificationError(clerkErr.message || "Saved locally. Clerk sync failed.");
          }
          setEditingField(null); // Close anyway since Convex worked
        }
      } 
      else if (editingField === 'about') {
        setEditingField(null);
      }
      else if (editingField === 'phoneNumber' || editingField === 'email') {
        try {
          if (editingField === 'phoneNumber') {
            const phoneNumber = await clerkUser.createPhoneNumber({ phoneNumber: editValue });
            await phoneNumber.prepareVerification();
            setPendingResource(phoneNumber);
            setIsVerifying(true);
          } else {
            const emailAddress = await (clerkUser as any).createEmailAddress({ emailAddress: editValue });
            await emailAddress.prepareVerification({ strategy: 'email_code' });
            setPendingResource(emailAddress);
            setIsVerifying(true);
          }
        } catch (clerkErr: any) {
          console.warn('Clerk identifier sync notice (non-blocking):', clerkErr.message);
          if (clerkErr.errors?.[0]?.code === 'session_reverification_required' || clerkErr.message?.includes('additional verification')) {
            // Inform user it's saved to profile but needs verification for account security
            setVerificationError("Saved to profile! Note: Manual verification in Account settings is needed for recovery security.");
            setTimeout(() => {
              setEditingField(null);
              setVerificationError(null);
            }, 3000);
          } else {
            setVerificationError(clerkErr.message);
            setTimeout(() => setEditingField(null), 2000);
          }
        }
      }
    } catch (error: any) {
      console.error('Global profile update error:', error);
      setVerificationError(error.message || 'Failed to update profile');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAttemptVerification = async () => {
    if (!pendingResource || !otpCode) return;
    setIsUpdating(true);
    setVerificationError(null);

    try {
      await pendingResource.attemptVerification({ code: otpCode });
      
      // Update Convex after successful verification
      if (editingField === 'phoneNumber') {
        await updateProfile({ clerkId: currentUser.clerkId, phoneNumber: editValue });
      } else if (editingField === 'email') {
        await updateProfile({ clerkId: currentUser.clerkId, email: editValue });
      }

      // Cleanup
      setIsVerifying(false);
      setEditingField(null);
      setOtpCode('');
      setPendingResource(null);
    } catch (error: any) {
      console.error('Verification failed:', error);
      setVerificationError(error.errors?.[0]?.longMessage || 'Invalid verification code');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser?.clerkId || !clerkUser) return;

    setIsUploading(true);
    try {
      // 1. Get upload URL
      const postUrl = await generateUploadUrl();

      // 2. Post file to storage
      const result = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const { storageId } = await result.json();

      // 3. Save storageId to user record (Convex)
      await updateProfileImage({
        clerkId: currentUser.clerkId,
        storageId
      });

      // 4. Update Clerk profile image
      try {
        await clerkUser.setProfileImage({ file });
      } catch (clerkErr) {
        console.warn('Clerk image sync failed (non-blocking):', clerkErr);
      }
    } catch (error) {
      console.error('Failed to upload image:', error);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const tabs = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'privacy', label: 'Privacy', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'storage', label: 'Storage and data', icon: Smartphone },
    { id: 'appearance', label: 'Appearance', icon: Sun },
    { id: 'help', label: 'Help', icon: HelpCircle },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-xl"
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="glass bg-[color:var(--sidebar-bg)]/90 w-full max-w-4xl h-[650px] rounded-3xl shadow-2xl flex overflow-hidden border border-[color:var(--border-color)] z-10"
            onClick={(e) => e.stopPropagation()}
          >
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          accept="image/*" 
          onChange={handleImageUpload} 
        />
        {/* Left Sidebar */}
        <div className="w-80 border-r border-[color:var(--border-color)] flex flex-col bg-[color:var(--input-bg)]/20 backdrop-blur-sm">
          <div className="p-8 flex items-center justify-between">
            <h2 className="text-3xl font-black text-[color:var(--text-primary)] tracking-tighter">Settings</h2>
            <button 
              onClick={onClose}
              className="p-2.5 rounded-xl hover:bg-[color:var(--item-hover-bg)] text-[color:var(--text-secondary)] transition-all active-scale shadow-sm border border-transparent hover:border-[color:var(--border-color)] lg:hidden"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-4">
            <div className="space-y-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as SettingsTab)}
                  className={`w-full flex items-center gap-4 px-5 py-4 rounded-2xl transition-all active-scale group ${
                    activeTab === tab.id 
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30' 
                      : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-[color:var(--text-primary)]'
                  }`}
                >
                  <tab.icon className={`w-5 h-5 flex-shrink-0 transition-transform ${activeTab === tab.id ? 'scale-110' : 'group-hover:scale-110'}`} />
                  <span className="font-bold text-sm tracking-tight">{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="mt-8 pt-6 border-t border-[color:var(--border-color)] px-4">
              <SignOutButton>
                <button className="w-full flex items-center gap-4 px-5 py-4 rounded-2xl text-red-500 font-bold hover:bg-red-500/10 transition-all active-scale group">
                  <LogOut className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  <span className="text-sm">Log out</span>
                </button>
              </SignOutButton>
            </div>
          </div>
        </div>

        {/* Right Content */}
        <div className="flex-1 overflow-y-auto bg-[color:var(--sidebar-bg)]">
          <div className="p-8 h-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="h-full"
              >
                {activeTab === 'profile' && (
                  <div className="space-y-10">
                <div className="flex flex-col items-center gap-6">
                  <div className="relative group">
                    <div className="w-36 h-36 rounded-[2.5rem] overflow-hidden ring-4 ring-blue-500/10 group-hover:ring-blue-500/40 transition-all relative shadow-2xl rotate-3 group-hover:rotate-0 duration-500">
                      {isUploading ? (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-10 backdrop-blur-sm">
                          <Loader2 className="w-10 h-10 text-white animate-spin" />
                        </div>
                      ) : null}
                      <img 
                        src={currentUser?.image || '/default-avatar.png'} 
                        alt="Profile" 
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading}
                      className="absolute -bottom-2 -right-2 p-3.5 bg-blue-600 rounded-2xl text-white shadow-xl opacity-0 group-hover:opacity-100 transition-all hover:bg-blue-700 disabled:opacity-50 active-scale scale-90 group-hover:scale-100"
                    >
                      <Camera className="w-6 h-6" />
                    </button>
                  </div>
                  <div className="text-center">
                    <h3 className="text-2xl font-black text-[color:var(--text-primary)] tracking-tight">{currentUser?.name}</h3>
                    <p className="text-green-500 text-xs font-black uppercase tracking-[0.2em] mt-1">{currentUser?.online ? '● Online' : '○ Offline'}</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Name Section */}
                  <div className="group relative bg-[color:var(--input-bg)]/30 backdrop-blur-sm p-6 rounded-3xl border border-[color:var(--border-color)] hover:border-blue-500/50 transition-all shadow-sm hover:shadow-md">
                    <div className="flex justify-between items-start">
                      <div className="space-y-2 flex-1">
                        <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em]">Your Name</p>
                        {editingField === 'name' ? (
                          <div className="flex items-center gap-3 mt-2 animate-scaleIn">
                            <input 
                              autoFocus
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                              className="bg-transparent border-b-2 border-blue-600 outline-none text-[color:var(--text-primary)] font-bold text-lg w-full py-1"
                            />
                            <div className="flex gap-1">
                              <button 
                                onClick={handleSaveEdit}
                                disabled={isUpdating}
                                className="p-2 text-white bg-green-500 rounded-xl hover:bg-green-600 transition-all active-scale shadow-lg shadow-green-500/20"
                              >
                                {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                              </button>
                              <button 
                                onClick={() => setEditingField(null)}
                                className="p-2 text-[color:var(--text-secondary)] bg-[color:var(--item-hover-bg)] rounded-xl hover:text-red-500 transition-all active-scale"
                              >
                                <X size={18} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="font-black text-lg text-[color:var(--text-primary)] tracking-tight">{currentUser?.name}</p>
                        )}
                        <p className="text-[11px] text-[color:var(--text-secondary)] font-medium leading-relaxed mt-1 opacity-70">
                          This is not your username or pin. This name will be visible to your CHAT contacts.
                        </p>
                      </div>
                      {editingField !== 'name' && (
                        <button 
                          onClick={() => handleStartEdit('name', currentUser?.name)}
                          className="p-2.5 text-[color:var(--text-secondary)] hover:text-blue-500 hover:bg-blue-500/10 rounded-2xl transition-all active-scale"
                        >
                          <Edit2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* About Section */}
                  <div className="group relative bg-[color:var(--input-bg)]/30 backdrop-blur-sm p-6 rounded-3xl border border-[color:var(--border-color)] hover:border-blue-500/50 transition-all shadow-sm hover:shadow-md">
                    <div className="flex justify-between items-start">
                      <div className="space-y-2 flex-1">
                        <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em]">About</p>
                        {editingField === 'about' ? (
                          <div className="flex items-center gap-3 mt-2 animate-scaleIn">
                            <input 
                              autoFocus
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                              className="bg-transparent border-b-2 border-blue-600 outline-none text-[color:var(--text-primary)] font-bold text-lg w-full py-1"
                            />
                            <div className="flex gap-1">
                              <button 
                                onClick={handleSaveEdit}
                                disabled={isUpdating}
                                className="p-2 text-white bg-green-500 rounded-xl hover:bg-green-600 transition-all active-scale shadow-lg shadow-green-500/20"
                              >
                                {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                              </button>
                              <button 
                                onClick={() => setEditingField(null)}
                                className="p-2 text-[color:var(--text-secondary)] bg-[color:var(--item-hover-bg)] rounded-xl hover:text-red-500 transition-all active-scale"
                              >
                                <X size={18} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="font-bold text-[color:var(--text-primary)] tracking-tight">{currentUser?.about || "Hey there! I am using CHAT."}</p>
                        )}
                      </div>
                      {editingField !== 'about' && (
                        <button 
                          onClick={() => handleStartEdit('about', currentUser?.about || "Hey there! I am using CHAT.")}
                          className="p-2.5 text-[color:var(--text-secondary)] hover:text-blue-500 hover:bg-blue-500/10 rounded-2xl transition-all active-scale"
                        >
                          <Edit2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Phone Section */}
                  <div className="group relative bg-[color:var(--input-bg)]/50 p-4 rounded-2xl border border-[color:var(--border-color)] hover:border-blue-500/50 transition-all">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1 flex-1">
                        <p className="text-xs font-bold text-blue-500 uppercase tracking-wider">Phone number</p>
                        {editingField === 'phoneNumber' ? (
                          <div className="space-y-3 mt-2">
                            {isVerifying ? (
                              <div className="space-y-2">
                                <p className="text-[11px] text-green-500 flex items-center gap-1">
                                  <Check size={12} /> OTP sent to {editValue}
                                </p>
                                <div className="flex items-center gap-2">
                                  <input 
                                    autoFocus
                                    placeholder="Enter OTP"
                                    value={otpCode}
                                    onChange={(e) => setOtpCode(e.target.value)}
                                    className="bg-transparent border-b-2 border-green-500 outline-none text-[color:var(--text-primary)] font-medium w-full py-1 tracking-[0.5em]"
                                  />
                                  <button 
                                    onClick={handleAttemptVerification}
                                    disabled={isUpdating || otpCode.length < 6}
                                    className="p-1 text-green-500 hover:bg-green-500/10 rounded-lg transition-colors disabled:opacity-50"
                                  >
                                    {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <input 
                                  autoFocus
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                                  placeholder="+91 XXXXX XXXXX"
                                  className="bg-transparent border-b-2 border-blue-600 outline-none text-[color:var(--text-primary)] font-medium w-full py-1"
                                />
                                <button 
                                  onClick={handleSaveEdit}
                                  disabled={isUpdating}
                                  className="p-1 text-green-500 hover:bg-green-500/10 rounded-lg transition-colors"
                                >
                                  {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                                </button>
                              </div>
                            )}
                            {verificationError && <p className="text-[10px] text-red-500 font-medium">{verificationError}</p>}
                            <div className="flex justify-end gap-2">
                              <button 
                                onClick={() => { setEditingField(null); setIsVerifying(false); }}
                                className="text-[10px] text-red-500 font-bold hover:underline"
                              >
                                CANCEL
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="font-medium text-[color:var(--text-primary)]">{currentUser?.phoneNumber || clerkUser?.primaryPhoneNumber?.phoneNumber || "Not set"}</p>
                        )}
                      </div>
                      {editingField !== 'phoneNumber' && (
                        <button 
                          onClick={() => handleStartEdit('phoneNumber', currentUser?.phoneNumber || clerkUser?.primaryPhoneNumber?.phoneNumber || "")}
                          className="p-2 text-[color:var(--text-secondary)] hover:text-blue-500 hover:bg-blue-500/10 rounded-xl transition-all"
                        >
                          <Edit2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Email Section */}
                  <div className="group relative bg-[color:var(--input-bg)]/50 p-4 rounded-2xl border border-[color:var(--border-color)] hover:border-blue-500/50 transition-all">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1 flex-1">
                        <p className="text-xs font-bold text-blue-500 uppercase tracking-wider">Email Address</p>
                        {editingField === 'email' ? (
                          <div className="space-y-3 mt-2">
                            {isVerifying ? (
                              <div className="space-y-2">
                                <p className="text-[11px] text-green-500 flex items-center gap-1">
                                  <Check size={12} /> OTP sent to {editValue}
                                </p>
                                <div className="flex items-center gap-2">
                                  <input 
                                    autoFocus
                                    placeholder="Enter OTP"
                                    value={otpCode}
                                    onChange={(e) => setOtpCode(e.target.value)}
                                    className="bg-transparent border-b-2 border-green-500 outline-none text-[color:var(--text-primary)] font-medium w-full py-1 tracking-[0.5em]"
                                  />
                                  <button 
                                    onClick={handleAttemptVerification}
                                    disabled={isUpdating || otpCode.length < 6}
                                    className="p-1 text-green-500 hover:bg-green-500/10 rounded-lg transition-colors disabled:opacity-50"
                                  >
                                    {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <input 
                                  autoFocus
                                  type="email"
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                                  placeholder="you@example.com"
                                  className="bg-transparent border-b-2 border-blue-600 outline-none text-[color:var(--text-primary)] font-medium w-full py-1"
                                />
                                <button 
                                  onClick={handleSaveEdit}
                                  disabled={isUpdating}
                                  className="p-1 text-green-500 hover:bg-green-500/10 rounded-lg transition-colors"
                                >
                                  {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                                </button>
                              </div>
                            )}
                            {verificationError && <p className="text-[10px] text-red-500 font-medium">{verificationError}</p>}
                            <div className="flex justify-end gap-2">
                              <button 
                                onClick={() => { setEditingField(null); setIsVerifying(false); }}
                                className="text-[10px] text-red-500 font-bold hover:underline"
                              >
                                CANCEL
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="font-medium text-[color:var(--text-primary)]">{currentUser?.email || clerkUser?.primaryEmailAddress?.emailAddress || "Not set"}</p>
                        )}
                      </div>
                      {editingField !== 'email' && (
                        <button 
                          onClick={() => handleStartEdit('email', currentUser?.email || clerkUser?.primaryEmailAddress?.emailAddress || "")}
                          className="p-2 text-[color:var(--text-secondary)] hover:text-blue-500 hover:bg-blue-500/10 rounded-xl transition-all"
                        >
                          <Edit2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'appearance' && (
              <div className="space-y-8 animate-in slide-in-from-right-4 duration-300">
                <div>
                  <h3 className="text-xl font-bold text-[color:var(--text-primary)] mb-6">Appearance</h3>
                  <div className="bg-[color:var(--input-bg)]/50 rounded-2xl p-6 border border-[color:var(--border-color)]">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="font-semibold text-[color:var(--text-primary)]">Theme</p>
                        <p className="text-sm text-[color:var(--text-secondary)]">Switch between light and dark mode</p>
                      </div>
                      <button
                        onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20"
                      >
                        {theme === 'light' ? (
                          <><Moon className="w-4 h-4" /> Dark Mode</>
                        ) : (
                          <><Sun className="w-4 h-4" /> Light Mode</>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab !== 'profile' && activeTab !== 'appearance' && (
              <div className="flex flex-col items-center justify-center h-full text-center py-20 animate-in fade-in duration-300">
                <div className="w-20 h-20 bg-[color:var(--input-bg)] rounded-full flex items-center justify-center mb-6">
                  {tabs.find(t => t.id === activeTab)?.icon && React.createElement(tabs.find(t => t.id === activeTab)!.icon, { className: "w-10 h-10 text-blue-500" })}
                </div>
                <h3 className="text-xl font-bold text-[color:var(--text-primary)] mb-2">
                  {tabs.find(t => t.id === activeTab)?.label} Settings
                </h3>
                <p className="text-[color:var(--text-secondary)] max-w-xs">
                  This section is coming soon. we are working hard to bring more CHAT features to you!
                </p>
              </div>
              )}
            </motion.div>
          </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </div>
      )}
    </AnimatePresence>
  );
}

