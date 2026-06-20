import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import UploadSection from './components/UploadSection';
import ThreeViewer from './components/ThreeViewer';
import FloorPlanEditor from './components/FloorPlanEditor';
import { convertImageToFloorPlan } from './services/ruleBasedConversion';
import { FloorPlanData } from './types';
import { RotateCcw, ChevronLeft, Layout, Pencil } from 'lucide-react';

type AppState = 'UPLOAD' | 'EDITING' | 'VIEWING';

export default function App() {
  const [data, setData] = useState<FloorPlanData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appState, setAppState] = useState<AppState>('UPLOAD');
  const [referenceImage, setReferenceImage] = useState<string | null>(null);

  const handleUpload = async (file: File) => {
    setIsLoading(true);
    setError(null);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        setReferenceImage(base64);
        try {
          // Use Rule-Based Deterministic conversion instead of AI
          const floorPlan = await convertImageToFloorPlan(base64);
          setData(floorPlan);
          setAppState('VIEWING');
        } catch (err) {
          console.error(String(err));
          // If auto-detection fails, still go to editor so user can draw manually
          setData({ walls: [], rooms: [], doors: [], windows: [], width: 1000, height: 1000 });
          setAppState('VIEWING');
        } finally {
          setIsLoading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(String(err));
      setError("An error occurred while uploading.");
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setData(null);
    setReferenceImage(null);
    setAppState('UPLOAD');
    setError(null);
  };

  const handleUpdateData = (newData: FloorPlanData) => {
    setData(newData);
  };

  const handleFinishEditing = () => {
    setAppState('VIEWING');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <AnimatePresence mode="wait">
        {appState === 'UPLOAD' && (
          <motion.div
            key="upload"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <UploadSection onUpload={handleUpload} isLoading={isLoading} />
            {error && (
              <div className="fixed bottom-12 left-1/2 -translate-x-1/2 bg-red-100 border border-red-200 text-red-600 px-6 py-3 rounded-xl shadow-lg font-medium flex items-center gap-3 z-50">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="hover:text-red-800 underline">Dismiss</button>
              </div>
            )}
          </motion.div>
        )}

        {appState === 'EDITING' && data && (
          <motion.div
            key="editor"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
            className="flex flex-col h-screen"
          >
            <div className="flex items-center justify-between p-4 bg-white border-b border-gray-100 shadow-sm z-50">
              <div className="flex items-center gap-4">
                <button onClick={handleReset} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div>
                  <h1 className="text-lg font-black tracking-tight text-gray-800">
                    <span className="text-blue-600">Plan</span>UP <span className="text-gray-300 font-medium mx-2">/</span> Drafting
                  </h1>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Rule-Based Geometry Editor</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={handleFinishEditing}
                  className="bg-blue-600 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all flex items-center gap-2"
                >
                  View 3D Model
                  <Layout className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 relative overflow-hidden">
              <FloorPlanEditor 
                data={data} 
                onUpdate={handleUpdateData} 
                referenceImage={referenceImage}
              />
            </div>
          </motion.div>
        )}

        {appState === 'VIEWING' && data && (
          <motion.div
            key="viewer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col h-screen p-6"
          >
            {/* Header in Viewer Mode */}
            <div className="flex items-center justify-between mb-6 px-4">
              <div className="flex items-center gap-6">
                <button 
                  onClick={() => setAppState('EDITING')}
                  className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <h1 className="text-2xl font-black tracking-tight">
                  <span className="text-blue-600">Plan</span>UP <span className="text-gray-400 font-medium text-lg ml-2">/ Viewer</span>
                </h1>
              </div>
              
              <div className="flex gap-4">
                <button 
                  onClick={() => setAppState('EDITING')}
                  className="flex items-center gap-2 bg-white border border-gray-200 px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm hover:bg-gray-50 transition-all"
                >
                  <Pencil className="w-4 h-4 text-blue-500" />
                  Edit Layout
                </button>
                <button 
                  onClick={handleReset}
                  className="flex items-center gap-2 bg-[#2c3e50] text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-md hover:bg-[#1a252f] transition-all"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset Project
                </button>
              </div>
            </div>

            {/* Viewer Canvas Area */}
            <div className="flex-1 w-full relative bg-white rounded-[2rem] overflow-hidden shadow-2xl border border-gray-100">
              <ThreeViewer data={data} onUpdate={handleUpdateData} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

