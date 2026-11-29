import { createContext, useContext, useState } from 'react';

// Shares the current page's background video with the one background layer in App.
const BgCtx = createContext({ video: null, setVideo: () => {} });

export function BackgroundProvider({ children }) {
  const [video, setVideo] = useState(null);
  return <BgCtx.Provider value={{ video, setVideo }}>{children}</BgCtx.Provider>;
}

export const useBackground = () => useContext(BgCtx);