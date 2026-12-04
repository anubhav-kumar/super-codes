import { useMemo } from 'react';
import { currencyOptions } from '../../utils/currencies.js';
import SelectField from './SelectField.jsx';

/** ISO 4217 codes: common Gulf and SEA codes first, then every code A-Z. Value is the code. */
export default function CurrencySelect({ placeholder = 'Choose a currency', ...props }) {
    const { common, all } = useMemo(() => currencyOptions(), []);
    return (
        <SelectField
            {...props}
            placeholder={placeholder}
            groups={[
                { label: 'Common', options: common },
                { label: 'All currencies', options: all },
            ]}
        />
    );
}
