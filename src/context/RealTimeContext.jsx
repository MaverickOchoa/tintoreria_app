import React, { createContext, useContext, useState, useEffect } from "react";

const RealTimeContext = createContext({
  now: new Date(),
  clockAlert: false,
});

export function RealTimeProvider({ children }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <RealTimeContext.Provider value={{ now, clockAlert: false }}>
      {children}
    </RealTimeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRealTime() {
  return useContext(RealTimeContext);
}
