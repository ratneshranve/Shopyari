import React, { createContext, useContext, useEffect, useState } from 'react';

import { hsLocal } from '../lib/storage';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
<<<<<<< HEAD
  // Home Service opens in LIGHT mode, like the rest of SMSPRO. It only changes when the customer
  // picks something in Account → Appearance (stored under the V2 keys, so older "system"
  // defaults from before this change no longer turn the app dark on a dark-mode phone/PC).
  const [themeMode, setThemeModeState] = useState(() => {
    const hasChosen = hsLocal.getItem('hasChosenThemeModeV2');
    if (hasChosen === 'true') {
      const savedMode = hsLocal.getItem('themeModeV2');
=======
  const [themeMode, setThemeModeState] = useState(() => {
    const hasChosen = hsLocal.getItem('hasChosenThemeMode');
    if (hasChosen === 'true') {
      const savedMode = hsLocal.getItem('themeMode');
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
      if (savedMode && ['system', 'light', 'dark'].includes(savedMode)) {
        return savedMode;
      }
    }
<<<<<<< HEAD
    return 'light';
=======
    return 'system';
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
  });

  const [effectiveTheme, setEffectiveTheme] = useState(() => {
    if (themeMode === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return themeMode;
  });

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
<<<<<<< HEAD
    const root = document.documentElement;
    // Remember how <html> looked before Home Service touched it, to put it back on the way out.
    const hadDarkClass = root.classList.contains('dark');
    const previousDataTheme = root.getAttribute('data-theme');
=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db

    const updateTheme = () => {
      const active = themeMode === 'system' ? (mediaQuery.matches ? 'dark' : 'light') : themeMode;
      setEffectiveTheme(active);

<<<<<<< HEAD
=======
      const root = document.documentElement;
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
      if (active === 'dark') {
        root.setAttribute('data-theme', 'dark');
        root.classList.add('dark');
      } else {
        root.removeAttribute('data-theme');
        root.classList.remove('dark');
      }
      hsLocal.setItem('theme', active);
<<<<<<< HEAD
      hsLocal.setItem('themeModeV2', themeMode);
=======
      hsLocal.setItem('themeMode', themeMode);
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
    };

    updateTheme();

    const handleChange = () => {
      if (themeMode === 'system') {
        updateTheme();
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleChange);
    }

    return () => {
<<<<<<< HEAD
      // Never leave Home Service's dark mode behind on the rest of the app.
      if (hadDarkClass) root.classList.add('dark');
      else root.classList.remove('dark');
      if (previousDataTheme) root.setAttribute('data-theme', previousDataTheme);
      else root.removeAttribute('data-theme');
=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else if (mediaQuery.removeListener) {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, [themeMode]);

  const setThemeMode = (mode) => {
    if (['system', 'light', 'dark'].includes(mode)) {
<<<<<<< HEAD
      hsLocal.setItem('hasChosenThemeModeV2', 'true');
=======
      hsLocal.setItem('hasChosenThemeMode', 'true');
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
      setThemeModeState(mode);
    }
  };

  const toggleTheme = () => {
    setThemeModeState((prev) => (effectiveTheme === 'light' ? 'dark' : 'light'));
  };

  return (
    <ThemeContext.Provider
      value={{
        theme: effectiveTheme,
        themeMode,
        setThemeMode,
        toggleTheme,
        isDark: effectiveTheme === 'dark'
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
