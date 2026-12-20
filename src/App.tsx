import { useState } from 'react';
import { Header, type TabKey } from './components/Header';
import { Visualizer3DTab } from './components/Visualizer3DTab';
import { LiveSolverTab } from './components/LiveSolverTab';
import { ModelInspectorTab } from './components/ModelInspectorTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { DeliverablesTab } from './components/DeliverablesTab';
import { PROJECT_META } from './data/projectData';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('visualizer');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="flex-1">
        {activeTab === 'visualizer' && <Visualizer3DTab />}
        {activeTab === 'solver' && <LiveSolverTab />}
        {activeTab === 'inspector' && <ModelInspectorTab />}
        {activeTab === 'analytics' && <AnalyticsTab />}
        {activeTab === 'deliverables' && <DeliverablesTab />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1440px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            {PROJECT_META.title} · {PROJECT_META.courseCode} {PROJECT_META.courseName}
          </div>
          <div>
            {PROJECT_META.studentName} · {PROJECT_META.registrationNo} · {PROJECT_META.university}
          </div>
        </div>
      </footer>
    </div>
  );
}
