import { useEffect, useState, useRef } from 'react';
import { BUTTON_CONTENT } from '../lib/constants';
import { useInstallationStore } from '../hooks/useInstallationStore';

export default function TabletScreen() {
  const [showStartScreen, setShowStartScreen] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });
  const [hoveredButton, setHoveredButton] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const { setSelectedButton, setStarted, clearSelection } = useInstallationStore();

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Home button handler - go back to start and reset displays
  const handleHomeClick = () => {
    clearSelection(); // Clear any selected button - displays will go to default video
    setStarted(false); // Hide button wheels on displays
    setShowStartScreen(true); // Show start screen on tablet
    setHoveredButton(null);
  };

  // Buttons as sections of the divided circle
  // Dividing lines are at: 30, 90, 150, 210, 270, 330 degrees
  // So sections are: 30-90, 90-150, 150-210, 210-270, 270-330, 330-30
  // Labels should be in the MIDDLE of each section (not on the lines)
  // Shifted one position to the left (counter-clockwise)
  const generateSectionButtons = () => {
    return [
      { id: 1, startAngle: 90, endAngle: 162, labelAngle: 126 },   // Top-left section
      { id: 2, startAngle: 162, endAngle: 234, labelAngle: 198 },  // Left section
      { id: 3, startAngle: 234, endAngle: 306, labelAngle: 270 },  // Bottom section
      { id: 4, startAngle: 306, endAngle: 378, labelAngle: 342 },  // Bottom-right section
      { id: 5, startAngle: 378, endAngle: 450, labelAngle: 414 },  // Right/Top-right section (wraps around)
    ];
  };

  const buttons = generateSectionButtons();

  useEffect(() => {
    if (!showStartScreen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCursorPos({ x: rect.width / 2, y: rect.height / 2 });
    }
  }, [showStartScreen]);

  const handleStart = (e: React.TouchEvent | React.MouseEvent) => {
    setIsDragging(true);
    e.preventDefault();
  };

  const handleMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDragging || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    let clientX: number, clientY: number;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // Always update position - free movement everywhere
    setCursorPos({ x, y });

    checkButtonHover(x, y);
  };

  const checkButtonHover = (x: number, y: number) => {
    if (!containerRef.current) return;

    const containerRect = containerRef.current.getBoundingClientRect();
    const centerX = containerRect.width / 2;
    const centerY = containerRect.height / 2;

    // Calculate distance from center
    const dx = x - centerX;
    const dy = y - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Calculate angle from center (0° = right, 90° = top, counter-clockwise)
    let angle = Math.atan2(-dy, dx) * (180 / Math.PI);
    if (angle < 0) angle += 360;

    const innerRadius = 40; // Small inner dead zone

    let foundHover: number | null = null;

    // Check if beyond the inner circle
    if (distance >= innerRadius) {
      // Find which section the angle falls into
      buttons.forEach((button) => {
        const start = button.startAngle;
        const end = button.endAngle;

        // Handle wrapping for section 5
        let inSection = false;
        if (end > 360) {
          if (angle >= start || angle <= (end - 360)) {
            inSection = true;
          }
        } else {
          if (angle >= start && angle < end) {
            inSection = true;
          }
        }

        if (inSection) {
          foundHover = button.id;
        }
      });
    }

    setHoveredButton(foundHover);
  };

  const handleEnd = () => {
    setIsDragging(false);

    if (hoveredButton) {
      // Update the store - this immediately notifies all subscribers
      setSelectedButton(hoveredButton);
    }

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCursorPos({ x: rect.width / 2, y: rect.height / 2 });
    }
    setHoveredButton(null);
  };

  // Start Screen with video background
  if (showStartScreen) {
    return (
      <div className="min-h-screen w-full relative overflow-hidden">
        {/* Background Video */}
        <video
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        >
          <source src="/tabbg.mp4" type="video/mp4" />
        </video>

        {/* Overlay for better button visibility */}
        <div className="absolute inset-0 bg-black/30"></div>

        {/* Fullscreen toggle button - top left corner (transparent) */}
        <button
          onClick={toggleFullscreen}
          className="absolute top-0 left-0 z-50 w-16 h-16 bg-transparent"
          style={{ touchAction: 'manipulation' }}
        />

        {/* Start Button */}
        <div className="absolute inset-0 flex items-center justify-center" style={{ marginTop: '-100px' }}>
          <button
            onClick={() => {
              setShowStartScreen(false);
              setStarted(true);
            }}
            className="rounded-full hover:scale-110 transition-transform duration-300 flex items-center justify-center"
            style={{ width: '500px', height: '500px', touchAction: 'manipulation', background: 'transparent' }}
          >
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center overflow-hidden"
      style={{
        backgroundImage: 'url(/tabbg.png)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        touchAction: 'none'
      }}
    >
      <div
        ref={containerRef}
        className="relative w-full h-full overflow-hidden"
        style={{ height: '100vh', touchAction: 'none' }}
        onMouseMove={handleMove}
        onTouchMove={(e) => { e.preventDefault(); handleMove(e); }}
        onMouseUp={handleEnd}
        onTouchEnd={handleEnd}
        onMouseLeave={handleEnd}
      >

        {/* Fullscreen toggle button - top left corner (transparent) */}
        <button
          onClick={toggleFullscreen}
          className="absolute top-0 left-0 z-50 w-16 h-16 bg-transparent"
          style={{ touchAction: 'manipulation' }}
        />

        {/* Home button - bottom center */}
        <button
          onClick={handleHomeClick}
          className="absolute bottom-16 left-1/2 z-50 transition-all duration-300 hover:scale-105 active:scale-95"
          style={{
            touchAction: 'manipulation',
            width: '200px',
            height: '50px',
            transform: 'translateX(-50%)',
            backgroundImage: 'url(/homebtn.png)',
            backgroundSize: 'contain',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
            border: 'none',
            backgroundColor: 'transparent',
          }}
        />

        {/* Hidden circle for detection - invisible but functional */}


        <div  
          ref={cursorRef}
          className={`absolute cursor-grab ${isDragging ? 'cursor-grabbing' : ''}`}
          style={{
            width: '200.29px',
            height: '200.26px',
            left: `${cursorPos.x}px`,
            top: `${cursorPos.y}px`,
            transform: `translate(-50%, -50%) ${hoveredButton ? 'scale(1.05)' : 'scale(1)'}`,
            touchAction: 'none',
            transition: isDragging ? 'none' : 'left 0.3s ease-out, top 0.3s ease-out, transform 0.15s ease',
            backgroundImage: 'url(/drag.png)',
            backgroundSize: 'contain',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
          onMouseDown={handleStart}
          onTouchStart={handleStart}
        />

      </div>
    </div>
  );
}
