import { registerRootComponent } from 'expo';

// Registers the background location task. It must load even when Android or iOS wakes the app
// with no screen, so keep this import here.
import './src/trip';

import App from './App';

registerRootComponent(App);
