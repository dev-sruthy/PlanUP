import React, { useCallback } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, Upload, FileText } from 'lucide-react';
import { cn } from '../lib/utils';

interface UploadSectionProps {
  onUpload: (file: File) => void;
  isLoading: boolean;
}

export default function UploadSection({ onUpload, isLoading }: UploadSectionProps) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUpload(file);
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onUpload(file);
  }, [onUpload]);

  return (
    <div className="relative flex flex-col items-center justify-center min-h-screen w-full px-6 overflow-hidden">
      {/* Background Grid */}
      <div 
        className="absolute inset-0 z-0"
        style={{
          backgroundImage: `linear-gradient(#e5e7eb 1px, transparent 1px), linear-gradient(90deg, #e5e7eb 1px, transparent 1px)`,
          backgroundSize: '40px 40px'
        }}
      />
      
      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
        {/* Left Content */}
        <motion.div 
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="flex flex-col gap-8"
        >
          <div className="flex items-center gap-2">
            <h1 className="text-4xl font-extrabold tracking-tighter text-[#1e293b]">
              <span className="text-blue-600">Plan</span>UP
            </h1>
          </div>
          
          <div className="flex flex-col gap-4">
            <h2 className="text-3xl md:text-5xl font-bold text-gray-900 leading-tight">
              A precise <span className="text-blue-600">Rule-Based</span><br />
              floor plan modeler.
            </h2>
            <p className="text-lg text-gray-600 max-w-md font-medium">
              Deterministic geometry extraction and drafting tools to turn sketches into 3D environments with zero guessing.
            </p>
          </div>
        </motion.div>

        {/* Right Upload Box */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative"
        >
          {/* Decorative shapes behind */}
          <div className="absolute -inset-4 bg-gray-100/50 rounded-[4rem] -z-10 blur-xl" />
          
          <div 
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            className={cn(
              "relative flex flex-col items-center gap-8 p-12 bg-white/40 backdrop-blur-sm border-2 border-dashed border-gray-300 rounded-[3rem] transition-all duration-500",
              isLoading ? "opacity-50 cursor-not-allowed" : "hover:border-blue-400 hover:bg-white/60 group"
            )}
          >
            <div className="w-24 h-24 bg-gray-200 rounded-full flex items-center justify-center group-hover:bg-blue-50 transition-colors">
              <ArrowDown className="w-10 h-10 text-gray-400 group-hover:text-blue-500 transition-colors" />
            </div>

            <div className="flex flex-col items-center gap-4 w-full">
              <label className={cn(
                "w-full cursor-pointer bg-[#2c3e50] text-white py-5 px-8 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-xl hover:bg-[#1a252f] transition-all active:scale-95",
                isLoading && "pointer-events-none"
              )}>
                <Upload className="w-5 h-5" />
                <span>{isLoading ? "Analyzing Geometry..." : "Step 1: Upload Floor Plan"}</span>
                <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} disabled={isLoading} />
              </label>
              <p className="text-sm font-semibold text-gray-500">
                Deterministic geometry engine will pre-trace walls
              </p>
            </div>

            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/40 rounded-[3rem]">
                <div className="flex flex-col items-center gap-4">
                  <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-blue-600 font-bold animate-pulse">Running Geometric Rules...</p>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Decorative Floating Elements */}
      <motion.div 
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        className="absolute bottom-12 left-12 p-4 bg-white rounded-2xl shadow-xl hidden lg:flex items-center gap-3 border border-gray-100"
      >
        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600">
          <FileText className="w-5 h-5" />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-bold text-gray-800">Fast Upload</span>
          <span className="text-[10px] text-gray-400">JPG, PNG supported</span>
        </div>
      </motion.div>
    </div>
  );
}
