import TextField from './TextField.jsx';

/** Native date input. The value is YYYY-MM-DD (or ''). Same props as TextField, plus min and max. */
export default function DateField(props) {
    return <TextField {...props} type="date" inputClassName="tabular-nums" />;
}
