import { expect } from 'chai';
import { NAME_LAENGE, nameAus } from './ablage';

describe('Name des Displays', () => {
    it('nimmt Text, übersetzte Namen und sonst die Kennung', () => {
        expect(nameAus('Wohnzimmer', 'tab5-e2d601')).to.equal('Wohnzimmer');
        expect(nameAus({ en: 'Kitchen', de: 'Küche' }, 'tab5-e2d601')).to.equal('Küche');
        expect(nameAus({ en: 'Kitchen' }, 'tab5-e2d601')).to.equal('Kitchen');
        expect(nameAus('', 'tab5-e2d601')).to.equal('tab5-e2d601');
        expect(nameAus('   ', 'tab5-e2d601')).to.equal('tab5-e2d601');
        expect(nameAus(undefined, 'tab5-e2d601')).to.equal('tab5-e2d601');
        expect(nameAus(42, 'tab5-e2d601')).to.equal('tab5-e2d601');
    });

    it('entfernt Steuerzeichen und kürzt', () => {
        expect(nameAus(' Flur\n\u0007oben\u007f ', 'tab5-e2d601')).to.equal('Fluroben');
        expect(nameAus('x'.repeat(100), 'tab5-e2d601')).to.have.length(NAME_LAENGE);
    });
});
