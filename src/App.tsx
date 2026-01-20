import { useEffect, useState } from 'react';
import TabletScreen from './components/TabletScreen';
import DisplayScreen1 from './components/DisplayScreen1';
import DisplayScreen2 from './components/DisplayScreen2';

function App() {
  const [screenType, setScreenType] = useState<'home' | 'tablet' | 'display1' | 'display2'>('home');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const screen = params.get('screen');

    if (screen === 'tablet') {
      setScreenType('tablet');
    } else if (screen === 'display1') {
      setScreenType('display1');
    } else if (screen === 'display2') {
      setScreenType('display2');
    }
  }, []);

  if (screenType === 'tablet') {
    return <TabletScreen />;
  }

  if (screenType === 'display1') {
    return <DisplayScreen1 />;
  }

  if (screenType === 'display2') {
    return <DisplayScreen2 />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-8">
      <div className="max-w-4xl w-full">
        <h1 className="text-5xl font-bold text-white mb-8 text-center">
          Multi-Screen Interactive Installation
        </h1>
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-8 shadow-2xl border border-slate-700">
          <p className="text-slate-300 mb-8 text-center text-lg">
            Choose which screen to display:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <a
              href="?screen=tablet"
              className="bg-gradient-to-br from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white rounded-xl p-8 text-center transition-all duration-300 hover:scale-105 shadow-lg hover:shadow-xl"
            >
              <div className="text-3xl mb-3">📱</div>
              <h2 className="text-2xl font-bold mb-2">Tablet Controller</h2>
              <p className="text-white/80 text-sm">Drag the cursor to control displays</p>
            </a>
            <a
              href="?screen=display1"
              className="bg-gradient-to-br from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl p-8 text-center transition-all duration-300 hover:scale-105 shadow-lg hover:shadow-xl"
            >
              <div className="text-3xl mb-3">🖥️</div>
              <h2 className="text-2xl font-bold mb-2">Display Screen 1</h2>
              <p className="text-white/80 text-sm">Shows buttons 1, 2, 3 (Right side)</p>
            </a>
            <a
              href="?screen=display2"
              className="bg-gradient-to-br from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl p-8 text-center transition-all duration-300 hover:scale-105 shadow-lg hover:shadow-xl"
            >
              <div className="text-3xl mb-3">🖥️</div>
              <h2 className="text-2xl font-bold mb-2">Display Screen 2</h2>
              <p className="text-white/80 text-sm">Shows buttons 4, 5, 6 (Left side)</p>
            </a>
          </div>
          <div className="mt-8 p-6 bg-slate-900/50 rounded-xl border border-slate-600">
            <h3 className="text-white font-semibold mb-3 flex items-center">
              <span className="mr-2">ℹ️</span>
              How to use:
            </h3>
            <ul className="text-slate-300 space-y-2 text-sm">
              <li>• Open the <strong>Tablet Controller</strong> on your tablet device</li>
              <li>• Open <strong>Display Screen 1</strong> in another browser window</li>
              <li>• Open <strong>Display Screen 2</strong> in a third browser window</li>
              <li>• Drag the center cursor on the tablet to any button</li>
              <li>• Watch the corresponding display screen light up with content</li>
              <li>• After 30 seconds of no interaction, screens return to home</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
