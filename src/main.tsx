import { render } from 'preact';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);
