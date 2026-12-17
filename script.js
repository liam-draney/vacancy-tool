const styleUrl = 'https://tiles.openfreemap.org/styles/dark';
const startCenter = [-90.1958, 38.6275];
const gridBearing = 15;

const otherincome = 100;
const vacancy = .10;
const expenses = 0.45;
const debtYield = 0.075;
const qualifiedshare = 0.8;
const historicRate = 0.45;
const converisonRate = 0.25;
const creditprice = 0.85;

const underwriting = (rent, perunitcost, caprate, loantocost, history, includeConversion) => {
    const income = (rent + otherincome) * 12;
    const noi = income * (1 - vacancy) * (1 - expenses);
    const value = noi / caprate;
    const maxloan = noi / debtYield;
    const askedLoan = perunitcost * loantocost;
    const loan = Math.min(maxloan, askedLoan);
    const loanCapped = maxloan < askedLoan;
    let historic = 0;
    if (history) {
        historic = perunitcost * qualifiedshare * historicRate * creditprice;
    }
    let conversion = 0;
    if (includeConversion) {
        conversion = perunitcost * qualifiedshare * converisonRate * creditprice;
    }
    const equity = Math.max(0, value - loan);
    const gap = Math.max(0, perunitcost - loan - historic - conversion - equity);

    return { noi, value, loan, loanCapped, historic, conversion, equity, gap };
}














const palette = {
    ground: '#111A25',
    water: '#030509',
    park: '#12201F',
    streetMinor: '#1D2836',
    streetMajor: '#2E3C4E',
    buildingLow: '#1E242D',
    buildingHigh: '#4A5462',
    label: '#8DA2B8',
    light: '#E4EAF1',
    sky: '#05080D',
    horizon: '#1A2738',
    site: '#6FA8E8',
    siteLit: '#CFE3FA'
};

const layerColors = {
    background: palette.ground,
    water: palette.water,
    waterway: palette.water,
    landuse_park: palette.park,
    road_area_pier: palette.streetMinor,
    road_pier: palette.streetMinor,
    highway_path: palette.streetMinor,
    highway_minor: palette.streetMinor,
    highway_major_casing: palette.ground,
    highway_major_inner: palette.streetMajor,
    highway_major_subtle: palette.streetMajor,
    highway_motorway_casing: palette.ground,
    highway_motorway_inner: palette.streetMajor,
    highway_motorway_subtle: palette.streetMajor,
    railway_transit: palette.streetMinor,
    railway_transit_dashline: palette.ground,
    railway_minor: palette.streetMinor,
    railway_minor_dashline: palette.ground,
    railway: palette.streetMinor,
    railway_dashline: palette.ground,
    water_name: palette.label,
    highway_name_other: palette.label,
    highway_name_motorway: palette.label,
    place_other: palette.label,
    place_suburb: palette.label,
    place_village: palette.label,
    place_town: palette.label,
    place_city: palette.label,
    place_city_large: palette.label,
    place_state: palette.label,
    place_country_other: palette.label,
    place_country_minor: palette.label,
    place_country_major: palette.label
};

const colorProperty = {
    background: 'background-color',
    fill: 'fill-color',
    line: 'line-color',
    symbol: 'text-color'
};

const removedLayers = ['building', 'road_oneway', 'road_oneway_opposite', 'landuse_residential', 'landcover_wood'];

let siteData;
let selectedSite;

const makeLine = (className, text) => {
    const line = document.createElement('p');
    line.className = className;
    line.textContent = text;
    return line;
};

const formatDollars = (amount) => `$${Math.round(amount).toLocaleString()}`;

const loadMap = async () => {
    try {
        const sitesResponse = await fetch('data/sites.json');
        if (!sitesResponse.ok) {
            throw new Error('Sites did not load');
        }
        siteData = await sitesResponse.json();

        const styleResponse = await fetch(styleUrl);
        if (!styleResponse.ok) {
            throw new Error('Map style did not load');
        }
        const style = await styleResponse.json();

        style.layers = style.layers.filter((layer) => !removedLayers.includes(layer.id) && !layer.id.startsWith('aeroway') && !layer.id.startsWith('boundary'));

        style.layers.forEach((layer) => {
            const color = layerColors[layer.id];
            if (color) {
                layer.paint[colorProperty[layer.type]] = color;
            }
            if (layer.type === 'symbol') {
                layer.paint['text-halo-color'] = palette.ground;
                layer.paint['text-halo-blur'] = 0;
            }
        });

        const waterLabels = style.layers.find((layer) => layer.id === 'water_name');
        waterLabels.layout['text-font'] = ['Noto Sans Italic'];
        const heightScale = 1.5;
        const minHeight = 30;
        const streetLabelIndex = style.layers.findIndex((layer) => layer.id === 'highway_name_other');
        style.layers.splice(streetLabelIndex, 0, {
            id: 'buildings-3d',
            type: 'fill-extrusion',
            source: 'openmaptiles',
            'source-layer': 'building',
            minzoom: 14,
            filter: ['!', ['has', 'hide_3d']],
            paint: {
                'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'render_height'], 0, palette.buildingLow, 150, palette.buildingHigh],
                'fill-extrusion-height': ['max', ['*', ['get', 'render_height'], heightScale], minHeight],
                'fill-extrusion-base': ['*', ['get', 'render_min_height'], heightScale],
                'fill-extrusion-opacity': 0.9
            }
        });

        style.light = { anchor: 'map', color: palette.light, intensity: 0.4 };
        style.sky = { 'sky-color': palette.sky, 'horizon-color': palette.horizon, 'atmosphere-blend': 0 };

        style.sources.sites = {
            type: 'geojson',
            data: {
                type: 'FeatureCollection',
                features: siteData.sites.map((site) => ({
                    type: 'Feature',
                    id: site.key,
                    geometry: { type: 'Point', coordinates: site.coordinates },
                    properties: { key: site.key }
                }))
            }
        };

        style.layers.push({
            id: 'sites',
            type: 'circle',
            source: 'sites',
            paint: {
                'circle-radius': 11, //11//
                'circle-color': ['case', ['boolean', ['feature-state', 'selected'], false], palette.siteLit, palette.site],
                'circle-stroke-width': 1.5,
                'circle-stroke-color': palette.ground
            }
        });

        style.layers.push({
            id: 'site-numbers',
            type: 'symbol',
            source: 'sites',
            layout: {
                'text-field': ['to-string', ['get', 'key']],
                'text-font': ['Noto Sans Bold'],
                'text-size': 13, //13//
                'text-allow-overlap': true,
                'text-ignore-placement': true
            },
            paint: {
                'text-color': palette.ground
            }
        });

        const map = new maplibregl.Map({
            container: 'map',
            style: style,
            center: startCenter,
            zoom: 15,
            pitch: 0,
            bearing: 0,
            attributionControl: { compact: false }
        });

        map.once('idle', () => {
            map.easeTo({ pitch: 38, bearing: gridBearing, duration: 3000 });
        });

        const sitePanel = document.querySelector('.site-panel');
        const photoBox = document.querySelector('.site-photos');
        const incentiveList = document.querySelector('.incentive-list');
        const sourceLink = document.querySelector('.site-source');
        const closeButton = document.querySelector('.close-button');
        const incentivePanel = document.querySelector('.incentive-panel');

        const underwritingPanel = document.querySelector('.underwriting-panel');
        const underwritingName = document.querySelector('.underwriting-name');
        const underwriteButton = document.querySelector('.underwrite-button');
        const underwriteSite = document.querySelector('.underwrite-site');
        const underwritingClose = document.querySelector('.underwriting-close');
        const rentInput = document.querySelector('#rent-input');
        const costInput = document.querySelector('#cost-input');
        const capInput = document.querySelector('#cap-input');
        const ltcInput = document.querySelector('#ltc-input');
        const historicInput = document.querySelector('#historic-input');
        const creditInput = document.querySelector('#credit-input');
        const historicResult = document.querySelector('.historic-result');
        const conversionResult = document.querySelector('.conversion-result');
        const rentValue = document.querySelector('.rent-value');
        const costValue = document.querySelector('.cost-value');
        const capValue = document.querySelector('.cap-value');
        const ltcValue = document.querySelector('.ltc-value');
        const stack = document.querySelector('.stack');
        const gapValue = document.querySelector('.gap-value');
        const loanWarning = document.querySelector('.loan-warning');

        map.on('click', 'sites', (event) => {

            if (selectedSite) {
                map.setFeatureState({ source: 'sites', id: selectedSite.key }, { selected: false });
            }
            const clickedKey = event.features[0].id;
            selectedSite = siteData.sites.find((site) => site.key === clickedKey);
            map.setFeatureState({ source: 'sites', id: selectedSite.key }, { selected: true });
            map.flyTo({ center: selectedSite.coordinates, zoom: 17.5, pitch: 0, bearing: 0 });

            document.querySelector('.site-key').textContent = selectedSite.key;
            document.querySelector('.site-name').textContent = selectedSite.name;
            document.querySelector('.site-address').textContent = selectedSite.address;
            document.querySelector('.site-size').textContent = selectedSite.size;
            document.querySelector('.site-tract').textContent = selectedSite.tract;
            document.querySelector('.site-owner').textContent = selectedSite.owner;
            document.querySelector('.site-status').textContent = selectedSite.status;
            sourceLink.textContent = selectedSite.source.label;
            sourceLink.href = selectedSite.source.url;
            underwriteSite.textContent = `Run the numbers for ${selectedSite.name}`;
            [rentInput, costInput, capInput, ltcInput].forEach((input) => {
                input.value = input.defaultValue;
            });

            photoBox.replaceChildren();
            selectedSite.photos.forEach((path) => {
                const photo = document.createElement('img');
                photo.src = path;
                photo.alt = `${selectedSite.name}, ${selectedSite.address}`;
                photoBox.append(photo);
            });

            incentiveList.replaceChildren();
            siteData.programs.forEach((program) => {
                const siteResult = selectedSite.results[program.id];
                const li = document.createElement('li');
                if (siteResult.result === 'Likely passes') {
                    li.classList.add('passes');
                } else if (siteResult.result === 'Fails') {
                    li.classList.add('fails');
                }
                const head = document.createElement('p');
                head.className = 'program-head';
                const name = document.createElement('span');
                name.className = 'program-name';
                name.textContent = program.name;
                const result = document.createElement('span');
                result.textContent = siteResult.result;
                head.append(name, result);
                li.append(
                    head,
                    makeLine('program-status', program.status),
                    makeLine('program-amount', program.amount)
                );
                incentiveList.append(li);
            });

            sitePanel.classList.add('is-open');
            incentivePanel.classList.add('is-open');
        });

        const clearSelection = () => {
            if (selectedSite) {
                map.setFeatureState({ source: 'sites', id: selectedSite.key }, { selected: false });
                selectedSite = null;
                sitePanel.classList.remove('is-open');
                underwritingPanel.classList.remove('is-open');
                incentivePanel.classList.remove('is-open');
                map.easeTo({ center: startCenter, zoom: 15, pitch: 38, bearing: gridBearing, duration: 1500 });
            }
        };

        map.on('click', (event) => {
            const clicked = map.queryRenderedFeatures(event.point, { layers: ['sites'] });
            if (clicked.length > 0) {
                return;
            }
            clearSelection();
        });

        closeButton.addEventListener('click', clearSelection);

        const updateUnderwriting = () => {
            const rent = Number(rentInput.value);
            const cost = Number(costInput.value);
            const capRate = Number(capInput.value);
            const loanToCost = Number(ltcInput.value);

            rentValue.textContent = formatDollars(rent);
            costValue.textContent = formatDollars(cost);
            capValue.textContent = `${capRate.toFixed(2)}%`;
            ltcValue.textContent = `${loanToCost}%`;

            const result = underwriting(rent, cost, capRate / 100, loanToCost / 100, historicInput.checked, creditInput.checked);

            const groups = [
                { name: 'Senior loan', amount: result.loan, className: 'floor-loan' },
                { name: 'Historic credits', amount: result.historic, className: 'floor-historic' },
                { name: 'HB 3231 credit (pending)', amount: result.conversion, className: 'floor-conversion' },
                { name: 'Sponsor equity', amount: result.equity, className: 'floor-equity' }
            ];

            let floorsLeft = 20;
            groups.forEach((group) => {
                group.floors = Math.min(Math.round(group.amount / cost * 20), floorsLeft);
                floorsLeft -= group.floors;
            });
            groups.push({ name: 'Funding gap', amount: result.gap, className: 'floor-gap', floors: floorsLeft });

            stack.replaceChildren();
            groups.reverse().forEach((group) => {
                const floorColumn = document.createElement('div');
                floorColumn.className = 'floors';
                for (let i = 0; i < group.floors; i++) {
                    const floor = document.createElement('div');
                    floor.className = `floor ${group.className}`;
                    floorColumn.append(floor);
                }

                const label = document.createElement('div');
                label.className = 'stack-label';
                label.append(makeLine('stack-name', group.name), makeLine('stack-amount', formatDollars(group.amount)));

                const row = document.createElement('div');
                row.className = 'stack-row';
                row.append(floorColumn, label);
                stack.append(row);
            });

            gapValue.textContent = formatDollars(result.gap);
            loanWarning.textContent = `At a 7.5% debt yield the loan stops at ${formatDollars(result.loan)}, below what you asked for.`;
            loanWarning.hidden = !result.loanCapped;
        };

        underwritingPanel.addEventListener('input', updateUnderwriting);

        underwriteButton.addEventListener('click', () => {
            underwritingName.textContent = selectedSite.name;
            historicInput.checked = selectedSite.results.historic.result === 'Likely passes';
            creditInput.checked = selectedSite.results.conversion.result === 'Likely passes';
            historicResult.textContent = `(${selectedSite.results.historic.result} for this site)`;
            conversionResult.textContent = `(${selectedSite.results.conversion.result} for this site)`;
            updateUnderwriting();
            underwritingPanel.classList.add('is-open');
        });

        underwritingClose.addEventListener('click', () => {
            underwritingPanel.classList.remove('is-open');
        });
        map.on('mouseenter', 'sites', () => {
            map.getCanvas().style.cursor = 'pointer';
        });

        map.on('mouseleave', 'sites', () => {
            map.getCanvas().style.cursor = '';
        });
    } catch (error) {
        document.querySelector('#map').hidden = true;
        document.querySelector('.map-message').hidden = false;
    }
};

loadMap();
