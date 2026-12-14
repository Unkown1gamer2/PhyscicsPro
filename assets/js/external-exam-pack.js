(function () {
    let registry = null;

    const yearOneGroups = {
        'Mechanics': ['Energy', 'F = MA', 'Moments', 'Motion Graphs', 'Projectiles', 'Resolving Components', 'Vectors & Scalars', 'SUVAT', 'Terminal Velocity', 'Work Done & Power'],
        'Waves': ['Interference', 'Polarisation', 'Refraction', 'General Waves', 'Stationary Waves'],
        'Materials': ['Density', 'Hookes Law', "Young's Modulus"]
    };

    const yearTwoGroups = {
        'Further Mechanics': ['Circular Motion', 'Momentum', 'SHM'],
        'Fields & Capacitance': ['Capacitors', 'Electric Fields', 'Gravitational Fields', 'Magnetic \u00a0Fields'],
        'Multiple Choice': ["Solutions to MCQ's"]
    };

    function getCompleted() {
        try {
            return JSON.parse(localStorage.getItem('externalExamPackCompleted') || '{}');
        } catch (error) {
            return {};
        }
    }

    function toggleCompleted(id, checkbox) {
        const completed = getCompleted();
        if (checkbox.checked) completed[id] = true;
        else delete completed[id];
        localStorage.setItem('externalExamPackCompleted', JSON.stringify(completed));
    }

    function makeLink(item, type) {
        const link = document.createElement('a');
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = type === 'MS'
            ? 'text-sm bg-purple-100 text-purple-800 px-3 py-1 rounded-full hover:bg-purple-200 transition-colors duration-200'
            : 'text-sm bg-blue-100 text-blue-800 px-3 py-1 rounded-full hover:bg-blue-200 transition-colors duration-200';
        const cleanTitle = item.title
            .replace(/\s*-\s*(Question Paper|Mark Scheme|QP|Solutions to MCQ's)$/i, '')
            .replace(/\bSHM\s*-\s*$/i, 'SHM')
            .replace(/\s*-\s*$/i, '');
        if (/AllQuestionsMotionGraphs|MS_AllQuestionsMotionGraphs/.test(item.url)) {
            link.textContent = `${type}: SHM — Additional Motion Graph Pack`;
        } else {
            link.textContent = `${type}: ${cleanTitle}`;
        }
        return link;
    }

    function toggleSection(contentId) {
        const content = document.getElementById(contentId);
        const arrow = document.getElementById(`${contentId}-arrow`);
        if (!content) return;

        const isHidden = content.classList.contains('hidden');
        content.classList.toggle('hidden');
        if (arrow) arrow.classList.toggle('rotate-180', isHidden);
    }

    function renderResourceRow(topicName, items, completed, yearName) {
        const row = document.createElement('div');
        row.className = 'border-t border-border px-6 py-4';

        const title = document.createElement('h4');
        title.className = 'font-semibold text-base mb-3 text-foreground';
        title.textContent = topicName;
        row.appendChild(title);

        const linksContainer = document.createElement('div');
        linksContainer.className = 'flex flex-wrap gap-3';

        items.forEach((item, index) => {
            const isMarkScheme = /mark scheme|solutions/i.test(item.title);
            const isMultipleChoice = /multiplechoice|mcq/i.test(item.title) || /Multiple_Choice/i.test(item.url);
            const type = isMarkScheme ? 'MS' : (isMultipleChoice ? 'MCQ' : 'QP');

            const itemWrapper = document.createElement('div');
            itemWrapper.className = 'flex items-center gap-2';

            if (!isMarkScheme) {
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                const itemId = `${yearName}|${topicName}|${index}|${item.url}`;
                checkbox.checked = Boolean(completed[itemId]);
                checkbox.title = `Mark ${item.title} as done`;
                checkbox.className = 'w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500 cursor-pointer';
                checkbox.onclick = (event) => {
                    event.stopPropagation();
                    toggleCompleted(itemId, checkbox);
                };
                itemWrapper.appendChild(checkbox);
            }

            itemWrapper.appendChild(makeLink(item, type));
            linksContainer.appendChild(itemWrapper);
        });

        row.appendChild(linksContainer);
        return row;
    }

    function renderYear(container, yearName, yearData, groups) {
        const yearCard = document.createElement('div');
        yearCard.className = 'glass-card rounded-xl overflow-hidden';

        const yearHeader = document.createElement('button');
        const yearId = `external-${yearName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        yearHeader.className = 'w-full px-6 py-4 flex items-center justify-between hover:bg-muted/10 transition-colors duration-200';
        yearHeader.onclick = () => toggleSection(yearId);
        yearHeader.innerHTML = `
            <div class="text-left">
                <h2 class="text-2xl font-bold">${yearName}</h2>
                ${yearName === 'All Year 2 Content'
                    ? '<p class="text-sm text-muted-foreground">All Year 2 content, including some Year 1 knowledge; written question packs and Multiple Choice packs</p>'
                    : '<p class="text-sm text-muted-foreground">All Year 1 content, including GCSE knowledge; written question packs and topic mark schemes</p>'}
            </div>
            <svg id="${yearId}-arrow" class="w-5 h-5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
            </svg>
        `;
        yearCard.appendChild(yearHeader);

        const yearContent = document.createElement('div');
        yearContent.id = yearId;
        yearContent.className = 'hidden px-6 pb-6 space-y-4';

        const completed = getCompleted();

        Object.keys(groups).forEach((groupName, groupIndex) => {
            const groupCard = document.createElement('div');
            groupCard.className = 'glass-card rounded-xl overflow-hidden';

            const groupId = `${yearId}-group-${groupIndex}`;
            const groupHeader = document.createElement('button');
            groupHeader.className = 'w-full px-6 py-4 flex items-center justify-between hover:bg-muted/10 transition-colors duration-200';
            groupHeader.onclick = (event) => {
                event.stopPropagation();
                toggleSection(groupId);
            };
            groupHeader.innerHTML = `
                <h3 class="text-lg font-bold">${groupName}</h3>
                <svg id="${groupId}-arrow" class="w-5 h-5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                </svg>
            `;
            groupCard.appendChild(groupHeader);

            const groupContent = document.createElement('div');
            groupContent.id = groupId;
            groupContent.className = 'hidden px-6 pb-6';

            groups[groupName].forEach((topicName) => {
                const items = yearData[topicName];
                if (Array.isArray(items) && items.length) {
                    groupContent.appendChild(renderResourceRow(topicName, items, completed, yearName));
                }
            });

            groupCard.appendChild(groupContent);
            yearContent.appendChild(groupCard);
        });

        yearCard.appendChild(yearContent);
        container.appendChild(yearCard);
    }

    function renderOtherFiles(container) {
        const otherFiles = registry['Other Files'];
        if (!Array.isArray(otherFiles) || otherFiles.length === 0) return;

        const completed = getCompleted();
        const yearOneNames = ['Electricity', 'Waves', 'Mechanics', 'Quantum', 'Particle', 'Materials'];
        const yearTwoNames = ['Thermal', 'F. Mech', 'G. Fields', 'M. Fields', 'E. Fields', 'Nuclear'];

        const subjectMap = {
            'Electricity': 'Electricity', 'Waves': 'Waves', 'Mechanics': 'Mechanics',
            'Quantum': 'Quantum Physics', 'Particle': 'Particle Physics', 'Materials': 'Materials',
            'Thermal': 'Thermal Physics', 'F. Mech': 'Further Mechanics',
            'G. Fields': 'Gravitational Fields', 'M. Fields': 'Magnetic Fields',
            'E. Fields': 'Electric Fields', 'Nuclear': 'Nuclear Physics'
        };

        const createYearDropdown = (categoryName, description, prefixes, id) => {
            const card = document.createElement('div');
            card.className = 'glass-card rounded-xl overflow-hidden';

            const header = document.createElement('button');
            header.className = 'w-full px-6 py-4 flex items-center justify-between hover:bg-muted/10 transition-colors duration-200';
            header.onclick = () => toggleSection(id);
            header.innerHTML = `
                <div class="text-left">
                    <h2 class="text-2xl font-bold">${categoryName}</h2>
                    <p class="text-sm text-muted-foreground">${description}</p>
                </div>
                <svg id="${id}-arrow" class="w-5 h-5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                </svg>
            `;
            card.appendChild(header);

            const content = document.createElement('div');
            content.id = id;
            content.className = 'hidden px-6 pb-6 space-y-4';

            const subjects = {};
            otherFiles.forEach((item) => {
                if (!prefixes.some((prefix) => item.title.startsWith(prefix))) return;

                let subjectName = 'Other Knowledge Packs';
                Object.keys(subjectMap).forEach((prefix) => {
                    if (item.title.startsWith(prefix)) subjectName = subjectMap[prefix];
                });

                if (!subjects[subjectName]) subjects[subjectName] = [];
                subjects[subjectName].push(item);
            });

            Object.keys(subjects).forEach((subjectName) => {
                const subjectCard = document.createElement('div');
                subjectCard.className = 'border-t border-border pt-4';

                const subjectTitle = document.createElement('h3');
                subjectTitle.className = 'text-lg font-bold text-accent mb-3';
                subjectTitle.textContent = subjectName;
                subjectCard.appendChild(subjectTitle);

                subjects[subjectName].forEach((item, index) => {
                    const row = document.createElement('div');
                    row.className = 'flex items-center gap-2 border-t border-border py-2';

                    const itemId = `other|${subjectName}|${index}|${item.url}`;
                    const checkbox = document.createElement('input');
                    checkbox.type = 'checkbox';
                    checkbox.checked = Boolean(completed[itemId]);
                    checkbox.title = `Mark ${item.title} as done`;
                    checkbox.className = 'w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500 cursor-pointer';
                    checkbox.onclick = (event) => {
                        event.stopPropagation();
                        toggleCompleted(itemId, checkbox);
                    };

                    const link = document.createElement('a');
                    link.href = item.url;
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.className = 'text-sm bg-blue-100 text-blue-800 px-3 py-1 rounded-full hover:bg-blue-200 transition-colors duration-200';
                    link.textContent = `QP: ${item.title}`;

                    row.appendChild(checkbox);
                    row.appendChild(link);
                    subjectCard.appendChild(row);
                });

                content.appendChild(subjectCard);
            });

            card.appendChild(content);
            container.appendChild(card);
        };

        createYearDropdown(
            'New Year 1 Content',
            'Brand-new material for students learning A-Level Year 1 topics they have not studied before',
            yearOneNames,
            'external-new-year-1'
        );
        createYearDropdown(
            'New Year 2 Content',
            'Brand-new material for students learning A-Level Year 2 topics they have not studied before',
            yearTwoNames,
            'external-new-year-2'
        );

        const various = otherFiles.filter((item) => /^AS Explain/i.test(item.title));
        if (various.length) {
            const card = document.createElement('div');
            card.className = 'glass-card rounded-xl overflow-hidden';
            const header = document.createElement('button');
            header.className = 'w-full px-6 py-4 flex items-center justify-between hover:bg-muted/10 transition-colors duration-200';
            header.onclick = () => toggleSection('external-various-questions');
            header.innerHTML = `
                <div class="text-left">
                    <h2 class="text-xl font-bold">Various Questions</h2>
                    <p class="text-sm text-muted-foreground">Additional mixed question packs</p>
                </div>
                <svg id="external-various-questions-arrow" class="w-5 h-5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            `;
            const content = document.createElement('div');
            content.id = 'external-various-questions';
            content.className = 'hidden px-6 pb-6';

            various.forEach((item) => {
                const row = document.createElement('div');
                row.className = 'flex items-center gap-2 border-t border-border py-2';
                const link = document.createElement('a');
                link.href = item.url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.className = 'text-sm bg-blue-100 text-blue-800 px-3 py-1 rounded-full hover:bg-blue-200 transition-colors duration-200';
                link.textContent = `QP: ${item.title}`;
                row.appendChild(link);
                content.appendChild(row);
            });

            card.appendChild(header);
            card.appendChild(content);
            container.appendChild(card);
        }
    }

    function renderMissingUmutech(container) {
        const card = document.createElement('div');
        card.className = 'accordion-card rounded-2xl overflow-hidden mt-8';

        const header = document.createElement('button');
        header.className = 'accordion-header w-full px-6 py-4 flex items-center justify-between transition-all duration-200';
        header.onclick = () => toggleSection('missing-umutech-content');
        header.innerHTML = `
            <div class="flex items-center gap-3">
                <span class="text-xl">⚠️</span>
                <div class="text-left">
                    <h2 class="text-xl font-bold">Missing UMU Tech Links & Content</h2>
                    <p class="text-xs text-muted-foreground">Detailed maker report — edit assets/umutech-perfect-registry.json</p>
                </div>
            </div>
            <svg id="missing-umutech-content-arrow" class="w-5 h-5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
            </svg>
        `;

        const content = document.createElement('div');
        content.id = 'missing-umutech-content';
        content.className = 'accordion-content hidden px-6 py-6 space-y-5 bg-orange-500/5';
        content.innerHTML = `
            <div class="rounded-xl border border-border p-4 space-y-2">
                <p class="font-bold text-orange-700 dark:text-orange-300">Registry mismatch: SHM</p>
                <p class="text-sm text-muted-foreground">The <code>SHM</code> array contains two entries whose URLs point to the AS Motion Graphs pack:</p>
                <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
                    <li><code>AllQuestionsMotionGraphs.pdf</code> — currently displayed as an unnamed SHM resource.</li>
                    <li><code>MS_AllQuestionsMotionGraphs.pdf</code> — currently displayed as an unnamed SHM mark scheme.</li>
                </ul>
                <p class="text-sm"><strong>Fix:</strong> replace both entries with the correct SHM question-pack and mark-scheme URLs, or remove them if they are not SHM resources.</p>
            </div>

            <div class="rounded-xl border border-border p-4 space-y-2">
                <p class="font-bold">Confirmed empty registry sections</p>
                <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
                    <li><code>Extra Questions from Year 1</code> — object exists but contains no links.</li>
                    <li><code>Extra Questions from Year 2</code> — object exists but contains no links.</li>
                </ul>
                <p class="text-sm"><strong>Fix:</strong> add these links as object arrays in <code>umutech-perfect-registry.json</code>, or leave the sections hidden if they should not appear.</p>
            </div>

            <div class="rounded-xl border border-border p-4 space-y-2">
                <p class="font-bold">Further Mechanics title/URL mismatch</p>
                <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
                    <li><code>F. Mech MCQ I</code> uses <code>PeriodicMotionMCQII.pdf</code>, so the visible title does not match the URL filename.</li>
                    <li><code>F. Mech MCQ II</code> is not present in <code>Other Files</code>.</li>
                </ul>
                <p class="text-sm"><strong>Fix:</strong> verify each Periodic Motion MCQ URL and rename the title/URL pair consistently.</p>
            </div>

            <div class="rounded-xl border border-border p-4 space-y-2">
                <p class="font-bold">Missing or uncertain new-content links</p>
                <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
                    <li>Thermal section: the source text uses “Thermal 1I”; the registry currently has the correctly named <code>Thermal II</code> link.</li>
                    <li>Magnetic Fields contains a non-breaking space in the topic key: <code>Magnetic Fields</code>. This may affect title matching.</li>
                    <li><code>Solutions to MCQ's</code> is marked as a resource but contains only one solution file, not the separate MCQ packs.</li>
                </ul>
            </div>

            <div class="rounded-xl border border-border p-4 space-y-2">
                <p class="font-bold">UMU Tech Page 2 status</p>
                <p class="text-sm text-muted-foreground">No Page 2 registry or source page was supplied. Add a new <code>Page 2 Content</code> object to the JSON and create matching grouped cards in <code>assets/js/external-exam-pack.js</code> before displaying Page 2.</p>
            </div>
        `;

        card.appendChild(header);
        card.appendChild(content);
        container.appendChild(card);
    }

    async function renderPage() {
        const container = document.getElementById('external-topics-container');
        if (!container) return;

        try {
            const response = await fetch('assets/umutech-perfect-registry.json');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            registry = await response.json();
        } catch (error) {
            container.innerHTML = '<p class="text-red-500">Could not load the UMU Tech question-pack registry.</p>';
            console.error(error);
            return;
        }

        container.innerHTML = '';
        const wrapper = document.createElement('div');
        wrapper.className = 'space-y-4';

        renderOtherFiles(wrapper);
        renderYear(wrapper, 'All Year 1 Content', registry['Year 1 Content'] || {}, yearOneGroups);
        renderYear(wrapper, 'All Year 2 Content', registry['Year 2 Content'] || {}, yearTwoGroups);

        container.appendChild(wrapper);
        renderMissingUmutech(container);
    }

    document.addEventListener('DOMContentLoaded', renderPage);
})();
