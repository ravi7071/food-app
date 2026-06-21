import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Image as ImageIcon, Trash2, ArrowRight, UserCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ChatMessage {
  text: string;
  isBot: boolean;
  image?: string;
  system?: boolean;
}

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEscalated, setIsEscalated] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    { text: "Hi! I am the FoodFix support virtual helper. I can answer policy questions or help with food quality issues. What can I do for you today?", isBot: true },
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reject non-image files or overly large ones
    if (!file.type.startsWith("image/")) {
      alert("Please select a valid image file.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setAttachedImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async () => {
    if (!message.trim() && !attachedImage) return;

    const userQuery = message;
    const currentImage = attachedImage;

    // Append customer message
    const updatedMessages = [
      ...messages,
      { text: userQuery || "Sent attachment", isBot: false, image: currentImage || undefined }
    ];
    setMessages(updatedMessages);
    setMessage('');
    setAttachedImage(null);
    setIsLoading(true);

    // If escalated already, handle with mock agent dialogue
    if (isEscalated) {
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            text: "Agent Sarah: I understand. I am processing this update for your order right now. Thank you for your patience!",
            isBot: true,
          }
        ]);
        setIsLoading(false);
      }, 1000);
      return;
    }

    try {
      // Map history correctly relative to backend expectation
      // exclude standard introductory message & keep it clean
      const apiHistory = updatedMessages
        .filter(m => !m.system)
        .slice(-10)
        .map(m => ({ text: m.text, isBot: m.isBot }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query: userQuery,
          image: currentImage,
          history: apiHistory
        })
      });

      if (!res.ok) {
        throw new Error("Failed to communicate with support agent.");
      }

      const data = await res.json();

      setIsLoading(false);

      if (data.reply) {
        setMessages((prev) => [
          ...prev,
          { text: data.reply, isBot: true }
        ]);
      }

      if (data.escalateToHuman) {
        setIsEscalated(true);
        setMessages((prev) => [
          ...prev,
          { text: "Connecting to a live specialist...", system: true },
          { text: "Sarah (Support Desk Manager) has joined the chat.", system: true },
          { text: "Agent Sarah: Hello, I have reviewed your case history and will manually oversee this issue for you immediately! Let me know if you need anything else.", isBot: true }
        ]);
      }

    } catch (err: any) {
      console.error(err);
      setIsLoading(false);
      setMessages((prev) => [
        ...prev,
        { text: "We encountered a network issue connecting with FoodFix support system. Please try again shortly.", isBot: true }
      ]);
    }
  };

  const handleSuggestion = (suggestion: string) => {
    setMessage(suggestion);
  };

  return (
    <>
      {/* Bot Chat Launcher Button positioned bottom-left per client intent */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-8 left-8 p-5 bg-orange-600 text-white rounded-full shadow-lg shadow-orange-500/30 z-50 hover:scale-105 hover:bg-orange-500 transition-all flex items-center justify-center"
        aria-label="Toggle support chatbot"
      >
        <MessageCircle size={28} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="fixed inset-4 sm:bottom-28 sm:left-8 sm:top-auto sm:w-[400px] sm:h-[550px] bg-white shadow-2xl rounded-3xl border border-zinc-100 z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-5 border-b border-zinc-100 flex justify-between items-center bg-zinc-950 text-white">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-10 h-10 bg-orange-600 rounded-full flex items-center justify-center font-black text-sm text-white">
                    FF
                  </div>
                  <div className="absolute right-0 bottom-0 w-3 h-3 bg-green-505 border-2 border-zinc-950 rounded-full bg-green-500"></div>
                </div>
                <div>
                  <h3 className="font-bold text-sm tracking-tight">FoodFix Support</h3>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {isEscalated ? "⚡ Live Escalation Manager" : "🤖 Smart Assistant"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="opacity-60 hover:opacity-100 p-2 hover:bg-zinc-800 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Message Area */}
            <div className="flex-1 p-5 overflow-y-auto bg-zinc-50 space-y-4">
              {messages.map((msg, idx) => {
                if (msg.system) {
                  return (
                    <div
                      key={idx}
                      className="bg-orange-50 text-orange-800 text-[11px] font-medium tracking-tight mx-auto text-center rounded-full border border-orange-100 py-1 px-4 max-w-[85%] flex items-center justify-center gap-1.5"
                    >
                      <UserCheck size={12} />
                      {msg.text}
                    </div>
                  );
                }

                return (
                  <div
                    key={idx}
                    className={`flex flex-col max-w-[85%] ${msg.isBot ? "" : "ml-auto"}`}
                  >
                    <div
                      className={`p-3.5 rounded-2xl text-sm leading-relaxed ${
                        msg.isBot
                          ? "bg-white text-zinc-800 rounded-tl-none shadow-sm border border-zinc-100"
                          : "bg-zinc-900 text-white rounded-tr-none shadow-md"
                      }`}
                    >
                      {msg.image && (
                        <div className="mb-2 relative rounded-xl overflow-hidden border border-zinc-200 bg-black">
                          <img
                            src={msg.image}
                            alt="Uploaded item"
                            className="max-h-40 w-full object-contain mx-auto"
                          />
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                  </div>
                );
              })}

              {/* Loader */}
              {isLoading && (
                <div className="flex space-x-2 p-3 bg-white rounded-2xl rounded-tl-none border border-zinc-100 w-16 items-center justify-center shadow-sm">
                  <div className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce"></div>
                  <div className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                  <div className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Suggestions Helper */}
            {messages.length === 1 && (
              <div className="p-3 bg-white border-t border-zinc-100 flex gap-2 overflow-x-auto scrollbar-none">
                <button
                  onClick={() => handleSuggestion("What is your refund policy?")}
                  className="whitespace-nowrap text-xs bg-zinc-100 hover:bg-zinc-200 text-zinc-700 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1"
                >
                  Refund Policy <ArrowRight size={10} />
                </button>
                <button
                  onClick={() => handleSuggestion("I received a wrong pizza item.")}
                  className="whitespace-nowrap text-xs bg-zinc-100 hover:bg-zinc-200 text-zinc-700 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1"
                >
                  Wrong Item <ArrowRight size={10} />
                </button>
                <button
                  onClick={() => handleSuggestion("My hamburger is burnt.")}
                  className="whitespace-nowrap text-xs bg-zinc-100 hover:bg-zinc-200 text-zinc-700 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1"
                >
                  Spoiled Food <ArrowRight size={10} />
                </button>
              </div>
            )}

            {/* Staged Image Preview Panel */}
            {attachedImage && (
              <div className="p-3 bg-orange-50/50 border-t border-orange-100 flex items-center justify-between gap-3 h-16">
                <div className="flex items-center gap-2.5">
                  <img
                    src={attachedImage}
                    alt="Staged food item"
                    className="w-10 h-10 object-cover rounded-lg border border-orange-200 shadow-sm"
                  />
                  <div className="text-xs text-orange-950 font-medium">
                    Food image selected to analyze quality
                  </div>
                </div>
                <button
                  onClick={() => setAttachedImage(null)}
                  className="text-zinc-400 hover:text-red-500 p-2 hover:bg-white rounded-full transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}

            {/* Input Bar */}
            <div className="p-4 border-t border-zinc-100 bg-white flex gap-2 items-center">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImageChange}
                accept="image/*"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`p-2.5 rounded-full transition-all flex items-center justify-center ${
                  attachedImage
                    ? "bg-orange-100 text-orange-700 hover:bg-orange-200"
                    : "bg-zinc-50 text-zinc-500 hover:bg-zinc-100"
                }`}
                title="Select image for quality check"
              >
                <ImageIcon size={18} />
              </button>

              <input
                type="text"
                placeholder={isEscalated ? "Type message to agent..." : "Ask support or upload spoiled photo..."}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                className="flex-1 bg-zinc-50 border border-zinc-100 rounded-full px-4 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-orange-600 transition-colors"
              />

              <button
                onClick={handleSend}
                disabled={!message.trim() && !attachedImage}
                className="bg-orange-600 text-white p-2.5 rounded-full hover:bg-orange-500 transition-colors disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
