import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import { Authenticator, ThemeProvider, createTheme, useAuthenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import './index.css';
import App from './App.tsx';
import outputs from '../amplify_outputs.json';

Amplify.configure(outputs);

function ConfirmSignUpFooter() {
  const { toSignIn, resendCode } = useAuthenticator();
  return (
    <footer className="confirm-footer">
      <button type="button" className="confirm-link" onClick={() => resendCode()}>
        Resend code
      </button>
      <button type="button" className="confirm-link" onClick={() => toSignIn()}>
        Back to sign in
      </button>
    </footer>
  );
}

const redBlackTheme = createTheme({
  name: 'red-black-theme',
  tokens: {
    colors: {
      primary: {
        10: '#ffe9ec',
        20: '#ffb3c0',
        40: '#e60023',
        60: '#b3001b',
        80: '#8c0015',
        90: '#6b0010',
        100: '#4d000c',
      },
      neutral: {
        10: '#f2f2f2',
        20: '#d9d9d9',
        40: '#595959',
        60: '#262626',
        80: '#141414',
        90: '#0a0a0a',
        100: '#000000',
      },
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={redBlackTheme}>
      <Authenticator
        loginMechanisms={['email']}
      components={{
        ConfirmSignUp: { Footer: ConfirmSignUpFooter },
      }}
    >
      <App />
    </Authenticator>
    </ThemeProvider>
  </StrictMode>,
);
