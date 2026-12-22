import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// P4: yüzey seçimi (tanıtım / kiracı / platform), router ve tasarım sistemi buraya.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main>Sofra</main>
  </StrictMode>,
);
