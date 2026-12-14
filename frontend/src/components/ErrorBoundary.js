import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught an error:', error, info);
    if (typeof this.props.onError === 'function') {
      this.props.onError(error, info);
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      if (typeof this.props.fallback === 'function') {
        return this.props.fallback({ error: this.state.error, retry: this.handleRetry });
      }
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="empty-state empty-state--hero" role="alert">
          <h2>Etwas ist schiefgelaufen</h2>
          <p>Dieser Bereich konnte nicht geladen werden.</p>
          <button type="button" className="btn btn--primary" onClick={this.handleRetry}>
            Erneut versuchen
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
