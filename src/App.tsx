import React from 'react';
import { AppProvider } from './context/AppContext';
import { PetaFullModule } from './components/modules/petaFull/PetaFullModule';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <PetaFullModule />
    </AppProvider>
  );
};

export default App;
