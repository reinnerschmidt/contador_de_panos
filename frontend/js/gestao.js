// Register datalabels globally
Chart.register(ChartDataLabels);
Chart.defaults.set('plugins.datalabels', {
    color: '#ffffff',
    font: { weight: 'bold' },
    anchor: 'end',
    align: 'start',
    offset: 4,
    formatter: function(value) {
        return value > 0 ? value : '';
    }
});

// Authentication Check
const currentUserObj = localStorage.getItem('techcloth_user');
if(!currentUserObj) {
    window.location.href = 'index.html';
}
const currentUserData = JSON.parse(currentUserObj);
if(currentUserData.role !== 'gestao' && currentUserData.role !== 'admin') {
    alert("Acesso restrito");
    window.location.href = 'index.html';
}

// UI Elements
document.getElementById('gestaoName').innerText = currentUserData.nome;
document.getElementById('btnLogout').addEventListener('click', () => {
    localStorage.removeItem('techcloth_user');
    window.location.href = 'index.html';
});

// Charts Instances
let sontaraChartInstance = null;
let socosatChartInstance = null;
let divPieChartInstance = null;

let posConsolidadoChartInstance = null;
let posSontaraChartInstance = null;
let posSocosatChartInstance = null;
let posDivergenciaChartInstance = null;

let consumoTipoChartInstance = null;
let tecRecebidosChartInstance = null;
let posRecebidosChartInstance = null;
let turnoRecebidosChartInstance = null;
let turnoDivergenciasChartInstance = null;

function getQueryParams() {
    const periodo = document.getElementById('filterPeriodo').value;
    const turno = document.getElementById('filterTurno').value;
    
    let startDate = '';
    let endDate = '';
    const today = new Date();

    if (periodo === 'diario') {
        startDate = document.getElementById('filterDateDiario').value;
        endDate = startDate;
    } else if (periodo === 'semanal') {
        const start = new Date(today);
        start.setDate(today.getDate() - 7);
        startDate = start.toISOString().split('T')[0];
        endDate = today.toISOString().split('T')[0];
    } else if (periodo === 'mensal') {
        const monthVal = document.getElementById('filterMonth').value; 
        if(monthVal) {
            const [yyyy, mm] = monthVal.split('-');
            const firstDay = new Date(yyyy, mm - 1, 1);
            const lastDay = new Date(yyyy, mm, 0);
            startDate = firstDay.toISOString().split('T')[0];
            endDate = lastDay.toISOString().split('T')[0];
        }
    } else if (periodo === 'personalizado') {
        startDate = document.getElementById('filterStartDate').value;
        endDate = document.getElementById('filterEndDate').value;
    }

    let query = `shift=${turno}`;
    if(startDate) query += `&start_date_str=${startDate}`;
    if(endDate) query += `&end_date_str=${endDate}`;
    
    return { query, periodo };
}

async function loadDashboard() {
    const { query } = getQueryParams();
    let url = `${API_BASE}/dashboard/dashboard?${query}`;

    try {
        const res = await fetch(url);
        if(!res.ok) throw new Error("Erro ao buscar dashboard");
        const data = await res.json();
        
        // Update Top Stats
        document.getElementById('dashRecebidos').innerText = data.recebidos_total;
        document.getElementById('dashDevolvidos').innerText = data.devolvidos_total;
        document.getElementById('dashDivergencias').innerText = data.divergencias_total;

        // Determine if we should show daily breakdown inside the charts
        let labelsSontara = ['Entregues', 'Devolvidos', 'Divergências'];
        let datasetsSontara = [{
            label: 'Total Sontara',
            data: [data.recebidos_sontara, data.devolvidos_sontara, data.divergencias_sontara],
            backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(16, 185, 129, 0.8)', 'rgba(239, 68, 68, 0.8)']
        }];

        let labelsSocosat = ['Entregues', 'Devolvidos', 'Divergências'];
        let datasetsSocosat = [{
            label: 'Total Socosat',
            data: [data.recebidos_socosat, data.devolvidos_socosat, data.divergencias_socosat],
            backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(16, 185, 129, 0.8)', 'rgba(239, 68, 68, 0.8)']
        }];

        const breakdownKeys = Object.keys(data.daily_breakdown || {}).sort();
        // If the user selects a range with multiple days (or even 1 day but wants to see the bar on the date)
        if (breakdownKeys.length > 0) {
            labelsSontara = breakdownKeys.map(k => { const p=k.split('-'); return `${p[2]}/${p[1]}`; });
            datasetsSontara = [
                { label: 'Entregues (Sontara)', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: breakdownKeys.map(k => data.daily_breakdown[k].recebidos_sontara) },
                { label: 'Devolvidos (Sontara)', backgroundColor: 'rgba(16, 185, 129, 0.8)', data: breakdownKeys.map(k => data.daily_breakdown[k].devolvidos_sontara) },
                { label: 'Divergências (Sontara)', backgroundColor: 'rgba(239, 68, 68, 0.8)', data: breakdownKeys.map(k => Math.abs(data.daily_breakdown[k].devolvidos_sontara - data.daily_breakdown[k].recebidos_sontara)) }
            ];
            
            labelsSocosat = breakdownKeys.map(k => { const p=k.split('-'); return `${p[2]}/${p[1]}`; });
            datasetsSocosat = [
                { label: 'Entregues (Socosat)', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: breakdownKeys.map(k => data.daily_breakdown[k].recebidos_socosat) },
                { label: 'Devolvidos (Socosat)', backgroundColor: 'rgba(16, 185, 129, 0.8)', data: breakdownKeys.map(k => data.daily_breakdown[k].devolvidos_socosat) },
                { label: 'Divergências (Socosat)', backgroundColor: 'rgba(239, 68, 68, 0.8)', data: breakdownKeys.map(k => Math.abs(data.daily_breakdown[k].devolvidos_socosat - data.daily_breakdown[k].recebidos_socosat)) }
            ];
        }

        // Render Sontara Chart (Bar)
        const ctxSontara = document.getElementById('sontaraChart').getContext('2d');
        if(sontaraChartInstance) sontaraChartInstance.destroy();
        sontaraChartInstance = new Chart(ctxSontara, {
            type: 'bar',
            data: { labels: labelsSontara, datasets: datasetsSontara },
            options: { responsive: true, maintainAspectRatio: false }
        });

        // Render Socosat Chart (Bar)
        const ctxSocosat = document.getElementById('socosatChart').getContext('2d');
        if(socosatChartInstance) socosatChartInstance.destroy();
        socosatChartInstance = new Chart(ctxSocosat, {
            type: 'bar',
            data: { labels: labelsSocosat, datasets: datasetsSocosat },
            options: { responsive: true, maintainAspectRatio: false }
        });

        // Render Pie Chart
        const ctxPie = document.getElementById('divergenciasPieChart').getContext('2d');
        if(divPieChartInstance) divPieChartInstance.destroy();
        divPieChartInstance = new Chart(ctxPie, {
            type: 'doughnut',
            data: {
                labels: ['Sontara', 'Socosat'],
                datasets: [{
                    data: [data.divergencias_sontara, data.divergencias_socosat],
                    backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(245, 158, 11, 0.8)'],
                    borderWidth: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });

        // Render Visão Analítica (5 New Charts)
        // 1. Comparação Recebidos (Sontara x Socosat)
        const ctxConsumoTipo = document.getElementById('consumoTipoChart').getContext('2d');
        if(consumoTipoChartInstance) consumoTipoChartInstance.destroy();
        consumoTipoChartInstance = new Chart(ctxConsumoTipo, {
            type: 'bar',
            data: {
                labels: ['Sontara', 'Socosat'],
                datasets: [{
                    label: 'Panos Recebidos',
                    data: [data.recebidos_sontara, data.recebidos_socosat],
                    backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(245, 158, 11, 0.8)']
                }]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // 2. Recebidos por Tecnologia
        const tecKeys = Object.keys(data.technology_breakdown || {}).sort();
        const ctxTecRecebidos = document.getElementById('tecRecebidosChart').getContext('2d');
        if(tecRecebidosChartInstance) tecRecebidosChartInstance.destroy();
        tecRecebidosChartInstance = new Chart(ctxTecRecebidos, {
            type: 'bar',
            data: {
                labels: tecKeys.map(k => String(k).toUpperCase()),
                datasets: [
                    { label: 'Sontara', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: tecKeys.map(k => data.technology_breakdown[k].recebidos_sontara) },
                    { label: 'Socosat', backgroundColor: 'rgba(245, 158, 11, 0.8)', data: tecKeys.map(k => data.technology_breakdown[k].recebidos_socosat) }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // 3. Recebidos por Posição (P4, P3, P2, P1)
        const posKeysDesc = Object.keys(data.position_breakdown || {}).sort((a,b) => b.localeCompare(a));
        const ctxPosRecebidos = document.getElementById('posRecebidosChart').getContext('2d');
        if(posRecebidosChartInstance) posRecebidosChartInstance.destroy();
        posRecebidosChartInstance = new Chart(ctxPosRecebidos, {
            type: 'bar',
            data: {
                labels: posKeysDesc,
                datasets: [
                    { label: 'Sontara', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: posKeysDesc.map(k => data.position_breakdown[k].recebidos_sontara) },
                    { label: 'Socosat', backgroundColor: 'rgba(245, 158, 11, 0.8)', data: posKeysDesc.map(k => data.position_breakdown[k].recebidos_socosat) }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // 4. Consumo por Turno
        const shiftKeys = Object.keys(data.shift_breakdown || {}).sort();
        const ctxTurnoRecebidos = document.getElementById('turnoRecebidosChart').getContext('2d');
        if(turnoRecebidosChartInstance) turnoRecebidosChartInstance.destroy();
        turnoRecebidosChartInstance = new Chart(ctxTurnoRecebidos, {
            type: 'bar',
            data: {
                labels: shiftKeys,
                datasets: [
                    { label: 'Sontara', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: shiftKeys.map(k => data.shift_breakdown[k].recebidos_sontara) },
                    { label: 'Socosat', backgroundColor: 'rgba(245, 158, 11, 0.8)', data: shiftKeys.map(k => data.shift_breakdown[k].recebidos_socosat) }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // 5. Divergências por Turno
        const ctxTurnoDiv = document.getElementById('turnoDivergenciasChart').getContext('2d');
        if(turnoDivergenciasChartInstance) turnoDivergenciasChartInstance.destroy();
        turnoDivergenciasChartInstance = new Chart(ctxTurnoDiv, {
            type: 'bar',
            data: {
                labels: shiftKeys,
                datasets: [
                    { label: 'Sontara', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: shiftKeys.map(k => data.shift_breakdown[k].divergencias_sontara) },
                    { label: 'Socosat', backgroundColor: 'rgba(245, 158, 11, 0.8)', data: shiftKeys.map(k => data.shift_breakdown[k].divergencias_socosat) },
                    { label: 'Total', backgroundColor: 'rgba(239, 68, 68, 0.8)', data: shiftKeys.map(k => data.shift_breakdown[k].divergencias_total) }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });


        // Render F220 Global Charts (Re-scoped old charts)
        // Consolidado Global F220
        const ctxPosConsolidado = document.getElementById('posConsolidadoChart').getContext('2d');
        if(posConsolidadoChartInstance) posConsolidadoChartInstance.destroy();
        posConsolidadoChartInstance = new Chart(ctxPosConsolidado, {
            type: 'bar',
            data: {
                labels: ['F220 Global'],
                datasets: [
                    { label: 'Recebidos', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: [data.recebidos_total] },
                    { label: 'Devolvidos', backgroundColor: 'rgba(16, 185, 129, 0.8)', data: [data.devolvidos_total] }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // Sontara F220
        const ctxPosSontara = document.getElementById('posSontaraChart').getContext('2d');
        if(posSontaraChartInstance) posSontaraChartInstance.destroy();
        posSontaraChartInstance = new Chart(ctxPosSontara, {
            type: 'bar',
            data: {
                labels: ['F220 Sontara'],
                datasets: [
                    { label: 'Recebidos', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: [data.recebidos_sontara] },
                    { label: 'Devolvidos', backgroundColor: 'rgba(16, 185, 129, 0.8)', data: [data.devolvidos_sontara] }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // Socosat F220
        const ctxPosSocosat = document.getElementById('posSocosatChart').getContext('2d');
        if(posSocosatChartInstance) posSocosatChartInstance.destroy();
        posSocosatChartInstance = new Chart(ctxPosSocosat, {
            type: 'bar',
            data: {
                labels: ['F220 Socosat'],
                datasets: [
                    { label: 'Recebidos', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: [data.recebidos_socosat] },
                    { label: 'Devolvidos', backgroundColor: 'rgba(16, 185, 129, 0.8)', data: [data.devolvidos_socosat] }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

        // Divergências F220
        const ctxPosDiv = document.getElementById('posDivergenciaChart').getContext('2d');
        if(posDivergenciaChartInstance) posDivergenciaChartInstance.destroy();
        posDivergenciaChartInstance = new Chart(ctxPosDiv, {
            type: 'bar',
            data: {
                labels: ['F220 Divergências'],
                datasets: [
                    { label: 'Sontara', backgroundColor: 'rgba(59, 130, 246, 0.8)', data: [data.divergencias_sontara] },
                    { label: 'Socosat', backgroundColor: 'rgba(245, 158, 11, 0.8)', data: [data.divergencias_socosat] },
                    { label: 'Total', backgroundColor: 'rgba(239, 68, 68, 0.8)', data: [data.divergencias_total] }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false },
            plugins: [ChartDataLabels]
        });

    } catch (e) {
        console.error(e);
    }
}

async function loadTopRankings() {
    try {
        const { query, periodo } = getQueryParams();
        
        const periodMap = {
            'diario': 'Diário',
            'semanal': 'Semanal',
            'mensal': 'Mensal',
            'personalizado': 'Personalizado'
        };
        const titleText = periodMap[periodo] || 'Mensal';
        
        document.getElementById('titleTopUsers').innerText = `Top 5 Gastadores (${titleText})`;
        document.getElementById('titleTopDivs').innerText = `Top 5 Divergências (${titleText})`;

        // Users
        const resUsers = await fetch(`${API_BASE}/dashboard/top-users?${query}`);
        const topUsers = await resUsers.json();
        const tbodyUsers = document.querySelector('#tabelaTopUsers tbody');
        tbodyUsers.innerHTML = '';
        topUsers.forEach((u, i) => {
            tbodyUsers.innerHTML += `<tr><td>${i+1}. ${u.nome} (ID ${u.user_id})</td><td><strong>${u.quantidade}</strong> unid.</td></tr>`;
        });

        // Divergências
        const resDivs = await fetch(`${API_BASE}/dashboard/top-divergences?${query}`);
        const topDivs = await resDivs.json();
        const tbodyDivs = document.querySelector('#tabelaTopDivergencias tbody');
        tbodyDivs.innerHTML = '';
        topDivs.forEach((u, i) => {
            tbodyDivs.innerHTML += `<tr><td>${i+1}. ${u.nome} (ID ${u.user_id})</td><td><span style="color:var(--danger); font-weight:bold;">${u.quantidade_divergente}</span> unid.</td></tr>`;
        });
    } catch (e) { console.error(e); }
}

// --- Email Configs ---
async function loadEmailConfigs() {
    try {
        const res = await fetch(`${API_BASE}/dashboard/email-configs`);
        const emails = await res.json();
        const tbody = document.querySelector('#tabelaEmails tbody');
        tbody.innerHTML = '';
        emails.forEach(c => {
            tbody.innerHTML += `
                <tr>
                    <td>${c.email}</td>
                    <td>${c.turno}</td>
                    <td><button class="btn-danger btn-del-email" data-id="${c.id}" style="padding: 0.25rem 0.5rem; width: auto;">X</button></td>
                </tr>
            `;
        });

        document.querySelectorAll('.btn-del-email').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.target.dataset.id;
                if(confirm("Remover este email?")) {
                    await fetch(`${API_BASE}/dashboard/email-configs/${id}`, { method: 'DELETE' });
                    loadEmailConfigs();
                }
            });
        });
    } catch (e) { console.error(e); }
}

document.getElementById('formEmailConfig').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        email: document.getElementById('newEmailConfig').value,
        turno: document.getElementById('newTurnoConfig').value
    };
    try {
        const res = await fetch(`${API_BASE}/dashboard/email-configs`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        if(res.ok) {
            document.getElementById('newEmailConfig').value = '';
            loadEmailConfigs();
        }
    } catch (e) { console.error(e); }
});

// --- Export to PDF & Mock Email ---
async function generatePDFBlob(exportType) {
    const content = document.getElementById('pdf-content');
    const ignoreElements = document.querySelectorAll('[data-html2canvas-ignore="true"]');
    ignoreElements.forEach(el => el.style.display = 'none');

    try {
        const canvas = await html2canvas(content, {
            scale: 1.5, 
            backgroundColor: '#0f172a',
            logging: false
        });
        const imgData = canvas.toDataURL('image/png');
        
        // A4 Paper definition
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        
        pdf.text(`Relatório de Gestão - Frequência: ${exportType.toUpperCase()}`, 10, 10);
        pdf.addImage(imgData, 'PNG', 0, 15, pdfWidth, pdfHeight);
        
        return pdf;

    } catch (err) {
        console.error("Erro ao gerar PDF blob", err);
        return null;
    } finally {
        ignoreElements.forEach(el => el.style.display = '');
    }
}

document.getElementById('btnExportPdf').addEventListener('click', async () => {
    const exportType = document.getElementById('exportType').value;
    console.log(`Exportando PDF no formato: ${exportType}`);
    
    const pdf = await generatePDFBlob(exportType);
    if(pdf) {
        pdf.save(`Relatorio_Gestao_${new Date().getTime()}.pdf`);
    } else {
        alert("Ocorreu um erro ao gerar o PDF.");
    }
});

// --- Mock Email Preview ---
document.getElementById('btnTestEmail').addEventListener('click', async () => {
    const exportType = document.getElementById('exportType').value;
    const filterTurno = document.getElementById('filterTurno').value;
    let shiftName = filterTurno.toUpperCase();
    if(shiftName === 'DIARIO') shiftName = 'DIÁRIO CONSOLIDADO';
    
    // 1. Generate PDF as Data URI to simulate an attachment
    const pdf = await generatePDFBlob(exportType);
    if(!pdf) return alert('Falha ao gerar o anexo do email');
    
    const pdfUri = pdf.output('datauristring');
    const recibos = document.getElementById('dashRecebidos').innerText;
    const devolucoes = document.getElementById('dashDevolvidos').innerText;
    const divergencias = document.getElementById('dashDivergencias').innerText;

    // 2. Open new window simulating an Email Client
    const emailWindow = window.open('', '_blank', 'width=800,height=900');
    if(!emailWindow) return alert('Pop-ups bloqueados. Libere para ver o mock do email.');

    emailWindow.document.write(`
        <!DOCTYPE html>
        <html lang="pt-br">
        <head>
            <meta charset="UTF-8">
            <title>Mock de Email Recebido - TechCloth</title>
            <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #e0e6ed; padding: 20px; line-height: 1.6; }
                .email-container { max-width: 600px; margin: 0 auto; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
                .header { background: #0f172a; color: white; padding: 20px; text-align: center; }
                .content { padding: 30px; color: #333; }
                .metricas { background: #f8fafc; padding: 15px; border-radius: 6px; margin: 20px 0; border: 1px solid #e2e8f0; }
                .metricas strong { color: #0f172a; }
                .attachment { border: 1px dashed #cbd5e1; padding: 15px; text-align: center; margin-top: 30px; background: #f1f5f9; border-radius: 6px; }
                .footer { background: #f8fafc; text-align: center; padding: 10px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }
            </style>
        </head>
        <body>
            <div class="email-container">
                <div class="header">
                    <h2>📊 Relatório TechCloth - ${shiftName}</h2>
                </div>
                <div class="content">
                    <p>Olá Equipe de Gestão,</p>
                    <p>Segue abaixo o resumo automático das movimentações de panos industriais do período selecionado.</p>
                    
                    <div class="metricas">
                        <p><strong>Total Recebidos:</strong> ${recibos}</p>
                        <p><strong>Total Devolvidos:</strong> ${devolucoes}</p>
                        <p style="color: #ef4444;"><strong>Total Divergências:</strong> ${divergencias}</p>
                    </div>

                    <p>Para visualizar as discrepâncias por usuários e gráficos detalhados, acesse o painel ou veja o PDF em anexo.</p>

                    <div class="attachment">
                        <p>📎 <strong>Anexo:</strong> Relatorio_${exportType}.pdf</p>
                        <a href="${pdfUri}" download="Relatorio_${exportType}.pdf" style="display:inline-block; margin-top:10px; padding:8px 16px; background:#3b82f6; color:white; text-decoration:none; border-radius:4px;">📥 Baixar Arquivo PDF</a>
                        <br><br>
                        <small>(O botão acima testará o download simulando baixar do email)</small>
                    </div>
                </div>
                <div class="footer">
                    <p>Este é um email automático gerado pelo sistema TechCloth MVP.</p>
                </div>
            </div>
        </body>
        </html>
    `);
    emailWindow.document.close();
});

// --- UI Filter Events ---
document.getElementById('filterPeriodo').addEventListener('change', function() {
    const val = this.value;
    
    document.getElementById('containerDiario').style.display = 'none';
    document.getElementById('containerMensal').style.display = 'none';
    document.getElementById('containerPersonalizado').style.display = 'none';
    
    if(val === 'diario') {
        document.getElementById('containerDiario').style.display = 'flex';
    } else if (val === 'mensal') {
        document.getElementById('containerMensal').style.display = 'flex';
    } else if (val === 'personalizado') {
        document.getElementById('containerPersonalizado').style.display = 'flex';
    }
});

// Initial Load
document.getElementById('filterDateDiario').valueAsDate = new Date();

// Populate Month Select with last 12 months
const monthSelect = document.getElementById('filterMonth');
const dateNow = new Date();
for (let i = 0; i < 12; i++) {
    const d = new Date(dateNow.getFullYear(), dateNow.getMonth() - i, 1);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const val = `${yyyy}-${mm}`;
    
    // Create label like "Março 2026"
    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    const label = `${monthNames[d.getMonth()]} ${yyyy}`;
    
    monthSelect.innerHTML += `<option value="${val}">${label}</option>`;
    monthSelect.innerHTML += `<option value="${val}">${label}</option>`;
}

const filterStartDateInputs = document.getElementById('filterStartDate');
if (filterStartDateInputs) filterStartDateInputs.valueAsDate = new Date(); // Today Local

document.getElementById('filterStartDate').valueAsDate = new Date(); // Today Local

function refreshAllData() {
    loadDashboard();
    loadTopRankings();
}

document.getElementById('btnFilter').addEventListener('click', refreshAllData);

refreshAllData();
loadEmailConfigs();
