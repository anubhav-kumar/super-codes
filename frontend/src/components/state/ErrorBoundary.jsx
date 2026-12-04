import { Component } from 'react';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';

/** Catches render errors in one part of a page (e.g. a detail section) so the rest still works. */
export default class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error) {
        // eslint-disable-next-line no-console
        console.error(error);
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <Alert
                tone="danger"
                title={this.props.title || 'This part could not be shown.'}
                action={
                    <Button size="sm" variant="secondary" onClick={() => this.setState({ error: null })}>
                        Retry
                    </Button>
                }
            />
        );
    }
}
