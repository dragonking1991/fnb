import { useState } from 'react';

/**
 * Local copy of server-rendered data: changes answer with fresh data at once,
 * and a later server render (navigation, refresh) takes over again.
 */
export function useServerValue<T>(server: T): [T, (next: T) => void] {
  const [value, setValue] = useState(server);
  const [rendered, setRendered] = useState(server);
  if (server !== rendered) {
    setRendered(server);
    setValue(server);
  }
  return [value, setValue];
}
