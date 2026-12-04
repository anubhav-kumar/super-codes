import { useMemo } from 'react';
import { countryOptions } from '../../utils/countries.js';
import SelectField from './SelectField.jsx';

/** Country list sorted by English name. Value is the ISO 3166-1 alpha-2 code. */
export default function CountrySelect({ placeholder = 'Choose a country', ...props }) {
    const options = useMemo(() => countryOptions(), []);
    return <SelectField {...props} placeholder={placeholder} options={options} />;
}
