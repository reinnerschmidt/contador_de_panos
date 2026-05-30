const API_BASE = '/api';

// State
let currentUser = null;
let currentRole = 'user'; // default login tab
let pollInterval = null;

// --- DOM Elements ---
const loginForm = document.getElementById('loginForm');
const cpfInput = document.getElementById('cpf');
const tabBtns = document.querySelectorAll('.tab-btn');
const loginError = document.getElementById('loginError');

// Admin Elements
const formNovoUsuario = document.getElementById('formNovoUsuario');
const formNovaEntrega = document.getElementById('formNovaEntrega');
const tabelaLogs = document.getElementById('tabelaLogs');
const selectUsuario = document.getElementById('selecionarUsuario');

// User Elements
const entregasList = document.getElementById('entregasList');
const sensorView = document.getElementById('sensorView');
const entregasView = document.getElementById('entregasView');
const resultView = document.getElementById('resultView');
const currentCountEl = document.getElementById('currentCount');
const expectedCountEl = document.getElementById('expectedCount');
const btnFinalizarScanner = document.getElementById('btnFinalizarScanner');
const btnVoltarInicio = document.getElementById('btnVoltarInicio');
const resEsperado = document.getElementById('resEsperado');
const resLido = document.getElementById('resLido');
const resultadoMessage = document.getElementById('resultadoMessage');
const resultadoTitle = document.getElementById('resultadoTitle');

// --- Navigation & Auth ---
document.addEventListener('DOMContentLoaded', () => {
    // Check if logged in
    const storedUser = localStorage.getItem('techcloth_user');
    if (storedUser) {
        currentUser = JSON.parse(storedUser);
        setupViewForRole();
    } else {
        // Enforce Login View if trying to access other pages
        if(window.location.pathname.includes('admin.html') || window.location.pathname.includes('user.html')) {
            window.location.href = 'index.html';
        }
    }

    // Login logic
    if (loginForm) {
        tabBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                tabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentRole = btn.dataset.role;
            });
        });

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const cpf = cpfInput.value;
            loginError.classList.add('hidden');

            try {
                const res = await fetch(`${API_BASE}/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ cpf, role: currentRole })
                });

                if (res.ok) {
                    const data = await res.json();
                    localStorage.setItem('techcloth_user', JSON.stringify(data));
                    if(data.role === 'admin') window.location.href = 'admin.html';
                    else if(data.role === 'gestao') window.location.href = 'gestao.html';
                    else window.location.href = 'user.html';
                } else {
                    loginError.classList.remove('hidden');
                }
            } catch (err) {
                console.error(err);
                loginError.classList.remove('hidden');
                loginError.innerText = "Erro ao conectar ao servidor.";
            }
        });
    }

    // Logout logic
    const logoutBtn = document.getElementById('logoutBtn');
    if(logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('techcloth_user');
            window.location.href = 'index.html';
        });
    }

    // Admin Init
    if(window.location.pathname.includes('admin.html')) {
        document.getElementById('adminName').innerText = currentUser.nome;
        loadAdminData();

        // Admin Tabs Logic
        const adminTabBtns = document.querySelectorAll('.dashboard-tabs .tab-btn');
        const adminTabContents = document.querySelectorAll('.tab-content');
        
        adminTabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                adminTabBtns.forEach(b => b.classList.remove('active'));
                adminTabContents.forEach(c => c.classList.add('hidden'));
                
                btn.classList.add('active');
                const targetId = btn.getAttribute('data-target');
                document.getElementById(targetId).classList.remove('hidden');
            });
        });


        formNovoUsuario.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            // Handle checkboxes
            const permitidos = [];
            if(document.getElementById('checkSontara').checked) permitidos.push('sontara');
            if(document.getElementById('checkSocosat').checked) permitidos.push('socosat');
            
            if(permitidos.length === 0) {
                alert("Selecione ao menos um tipo de pano permitido.");
                return;
            }

            const payload = {
                cpf: document.getElementById('newCpf').value,
                nome: document.getElementById('newNome').value,
                posicao: document.getElementById('newPosicao').value,
                tecnologia: document.getElementById('newTech').value,
                panos_permitidos: permitidos.join(','),
            };
            try {
                const res = await fetch(`${API_BASE}/users`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if(res.ok) {
                    alert('Usuário criado com sucesso!');
                    formNovoUsuario.reset();
                    loadAdminData(); // refresh dropdown
                } else {
                    const data = await res.json();
                    alert(`Erro: ${data.detail}`);
                }
            } catch (err) {
                console.error(err);
            }
        });

        // Load specific user's allowed cloths when clicking "Buscar"
        const btnBuscarUsuario = document.getElementById('btnBuscarUsuario');
        const selecionarPano = document.getElementById('selecionarPano');
        
        btnBuscarUsuario.addEventListener('click', () => {
            const rawVal = selectUsuario.value;
            if(!rawVal) {
                alert('Digite ou selecione um usuário primeiro.');
                return;
            }
            
            let userObj = null;
            const match = rawVal.match(/\(ID:(\d+)\)/);
            
            if (match) {
                const userId = parseInt(match[1]);
                userObj = (window.cachedUsers || []).find(u => u.id === userId);
            } else {
                // Manual Search Fallback
                const searchStr = rawVal.toLowerCase().trim();
                userObj = (window.cachedUsers || []).find(u => 
                    u.role === 'user' && (u.nome.toLowerCase().includes(searchStr) || u.cpf.includes(searchStr))
                );
            }

            if (!userObj) {
                alert('Usuário não encontrado. Verifique o Nome ou Chapa digitada.');
                return;
            }

            // Force auto-fill input to correct format for the submission form
            selectUsuario.value = `${userObj.nome} - Chapa: ${userObj.cpf} (ID:${userObj.id})`;

            const panosPermitidosStr = userObj.panos_permitidos || "";
            const panosArray = panosPermitidosStr.split(',').filter(p => p.trim() !== "");

            selecionarPano.innerHTML = ''; // clear options
            selecionarPano.disabled = false;
            
            if(panosArray.length > 0) {
                panosArray.forEach(pano => {
                    selecionarPano.innerHTML += `<option value="${pano.trim()}">${pano.trim().charAt(0).toUpperCase() + pano.trim().slice(1)}</option>`;
                });
            } else {
                selecionarPano.innerHTML = '<option value="">Nenhum pano permitido configurado</option>';
            }
        });

        formNovaEntrega.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const panoValue = document.getElementById('selecionarPano').value;
            if(!panoValue) {
                alert('Por favor, busque e selecione o usuário para liberar o pano correspondente.');
                return;
            }

            const rawVal = selectUsuario.value;
            let userId = null;
            const match = rawVal.match(/\(ID:(\d+)\)/);
            
            if(match) {
                userId = parseInt(match[1]);
            } else {
                // Manual search on submit just in case they bypass "Buscar"
                const searchStr = rawVal.toLowerCase().trim();
                const userObj = (window.cachedUsers || []).find(u => 
                    u.role === 'user' && (u.nome.toLowerCase().includes(searchStr) || u.cpf.includes(searchStr))
                );
                if(userObj) userId = userObj.id;
            }

            if(!userId) {
                alert('Usuário inválido. Clique em Buscar primeiro ou selecione uma opção válida na lista.');
                return;
            }

            const payload = {
                user_id: userId,
                tipo_pano: panoValue,
                quantidade_entregue: parseInt(document.getElementById('quantidadePano').value)
            };
            try {
                const res = await fetch(`${API_BASE}/deliveries`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if(res.ok) {
                    alert('Entrega registrada com sucesso!');
                    // formNovaEntrega.reset();
                    document.getElementById('quantidadePano').value = '';
                    selecionarPano.innerHTML = '<option value="">Selecione o usuário primeiro...</option>';
                    selecionarPano.disabled = true;
                    loadAdminData(); // Refresh Tables
                } else {
                    alert('Erro ao registrar entrega');
                }
            } catch (err) {
                console.error(err);
            }
        });

        // Edit Modal Logic
        const editModal = document.getElementById('editModal');
        const formEditarUsuario = document.getElementById('formEditarUsuario');
        const btnCancelEdit = document.getElementById('btnCancelEdit');

        btnCancelEdit.addEventListener('click', () => {
            editModal.classList.add('hidden');
        });

        formEditarUsuario.addEventListener('submit', async (e) => {
            e.preventDefault();
            const userId = document.getElementById('editUserId').value;
            
            const permitidos = [];
            if(document.getElementById('editSontara').checked) permitidos.push('sontara');
            if(document.getElementById('editSocosat').checked) permitidos.push('socosat');
            
            if(permitidos.length === 0) {
                alert("Selecione ao menos um tipo de pano permitido.");
                return;
            }

            const payload = {
                cpf: document.getElementById('editCpf').value,
                nome: document.getElementById('editNome').value,
                posicao: document.getElementById('editPosicao').value,
                tecnologia: document.getElementById('editTech').value,
                panos_permitidos: permitidos.join(','),
            };

            try {
                const res = await fetch(`${API_BASE}/users/${userId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if(res.ok) {
                    alert('Usuário atualizado com sucesso!');
                    editModal.classList.add('hidden');
                    loadAdminData();
                } else {
                    const data = await res.json();
                    alert(`Erro: ${data.detail}`);
                }
            } catch (err) { console.error(err); }
        });

    } // End of Admin Init

    // User Init
    if(window.location.pathname.includes('user.html')) {
        document.getElementById('userName').innerText = currentUser.nome;
        loadUserDeliveries();

        btnVoltarInicio.addEventListener('click', () => {
            resultView.classList.add('hidden');
            sensorView.classList.add('hidden');
            entregasView.classList.remove('hidden');
            loadUserDeliveries();
        });
    }
});

function setupViewForRole() {
    // Basic protection if user goes into wrong URL manually
    if(window.location.pathname.includes('admin.html') && currentUser.role !== 'admin') {
        window.location.href = 'user.html';
    }
    if(window.location.pathname.includes('user.html') && currentUser.role !== 'user') {
        window.location.href = 'admin.html';
    }
}

// --- Admin Functions ---
async function loadAdminData() {
    try {
        // Load Users for Dropdown
        const usersRes = await fetch(`${API_BASE}/users`);
        const users = await usersRes.json();
        window.cachedUsers = users;
        
        // Populate User Dropdown for deliveries via datalist
        const listaUsuariosDOM = document.getElementById('listaUsuarios');
        if (listaUsuariosDOM) {
            listaUsuariosDOM.innerHTML = '';
            users.filter(u => u.role === 'user').forEach(u => {
                const label = `${u.nome} - Chapa: ${u.cpf} (ID:${u.id})`;
                listaUsuariosDOM.innerHTML += `<option value="${label}" data-id="${u.id}" data-permitidos="${u.panos_permitidos}"></option>`;
            });
            // Also reset the text input if it exists
            if (selectUsuario) selectUsuario.value = '';
        }

        // Populate User Management Table
        const tabelaUsuarios = document.getElementById('tabelaUsuarios');
        const tbodyUsuarios = tabelaUsuarios.querySelector('tbody');
        tbodyUsuarios.innerHTML = '';
        
        users.filter(u => u.role === 'user').forEach(u => {
            const tr = document.createElement('tr');
            
            // Panos badged
            const panosArray = (u.panos_permitidos || "").split(',').filter(p => p.trim() !== "");
            const panosBadges = panosArray.map(p => `<span class="badge ok" style="margin-right:4px;">${p}</span>`).join('');
            
            tr.innerHTML = `
                <td>${u.id}</td>
                <td>${u.nome}</td>
                <td>${u.cpf}</td>
                <td>${u.posicao}</td>
                <td style="text-transform: capitalize">${u.tecnologia}</td>
                <td>${panosBadges || '<span class="badge" style="background:#444">Nenhum</span>'}</td>
                <td>
                    <button class="btn-primary btn-edit-user" data-id="${u.id}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; width: auto;">Editar</button>
                    <button class="btn-danger btn-del-user" data-id="${u.id}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; width: auto; margin-left: 0.25rem;">X</button>
                </td>
            `;
            tbodyUsuarios.appendChild(tr);
        });

        // Attach event listeners for Edit & Delete buttons
        document.querySelectorAll('.btn-edit-user').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const userId = parseInt(e.target.dataset.id);
                openEditModal(users.find(u => u.id === userId));
            });
        });

        document.querySelectorAll('.btn-del-user').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const userId = parseInt(e.target.dataset.id);
                if(confirm('Tem certeza que deseja excluir este usuário?')) {
                    try {
                         const res = await fetch(`${API_BASE}/users/${userId}`, { method: 'DELETE' });
                         if(res.ok) {
                             alert('Removido com sucesso!');
                             loadAdminData();
                         }
                    } catch (err) { console.error(err); }
                }
            });
        });

        // Search Filter for Users Table
        const searchInput = document.getElementById('searchUsuario');
        if (searchInput) {
            // Remove previous event listener if any to avoid duplicates
            const newSearchInput = searchInput.cloneNode(true);
            searchInput.parentNode.replaceChild(newSearchInput, searchInput);
            
            newSearchInput.addEventListener('keyup', function() {
                const term = this.value.toLowerCase();
                const rows = tbodyUsuarios.querySelectorAll('tr');
                
                rows.forEach(row => {
                    const id = row.cells[0].textContent.toLowerCase();
                    const nome = row.cells[1].textContent.toLowerCase();
                    const cpf = row.cells[2].textContent.toLowerCase();
                    const posicao = row.cells[3].textContent.toLowerCase();
                    const tec = row.cells[4].textContent.toLowerCase();
                    
                    if (nome.includes(term) || cpf.includes(term) || 
                        posicao.includes(term) || tec.includes(term) ||
                        id.includes(term)) {
                        row.style.display = '';
                    } else {
                        row.style.display = 'none';
                    }
                });
            });
        }

        // Load Divergence Logs
        const logsRes = await fetch(`${API_BASE}/reports/divergences`);
        window.currentLogs = await logsRes.json();
        
        // Define global sorting state if not exists
        if(typeof window.logsSortMode === 'undefined') {
            window.logsSortMode = 'date_desc'; // Option: 'date_desc', 'diff_desc'
        }

        const thSortDiferenca = document.getElementById('thSortDiferenca');
        if(thSortDiferenca) {
            // Prevent multiple listeners by cloning
            const newTh = thSortDiferenca.cloneNode(true);
            thSortDiferenca.parentNode.replaceChild(newTh, thSortDiferenca);
            
            newTh.addEventListener('click', () => {
                if (window.logsSortMode === 'diff_desc') {
                    window.logsSortMode = 'date_desc';
                    newTh.innerText = 'Diferença ↕';
                } else {
                    window.logsSortMode = 'diff_desc';
                    newTh.innerText = 'Diferença ⬇';
                }
                renderLogsTable();
            });
        }

        renderLogsTable();

        // Load Pending Deliveries
        const pendingRes = await fetch(`${API_BASE}/deliveries/pending`);
        const pendingDeliveries = await pendingRes.json();
        
        const tabelaPendentes = document.getElementById('tabelaPendentes');
        const tbodyPendentes = tabelaPendentes.querySelector('tbody');
        tbodyPendentes.innerHTML = '';
        
        pendingDeliveries.forEach(delivery => {
            // Find user name
            const user = users.find(u => u.id === delivery.user_id);
            const userName = user ? user.nome : 'Desconhecido';
            
            const tr = document.createElement('tr');
            const data = new Date(delivery.data_hora).toLocaleString('pt-BR');
            
            tr.innerHTML = `
                <td>#${delivery.id}</td>
                <td>${data}</td>
                <td>${delivery.user_id}</td>
                <td>${userName}</td>
                <td style="text-transform: capitalize">${delivery.tipo_pano}</td>
                <td>${delivery.quantidade_entregue}</td>
                <td><span class="badge" style="background: rgba(245, 158, 11, 0.2); color: var(--warning);">Pendente</span></td>
            `;
            tbodyPendentes.appendChild(tr);
        });

    } catch (err) {
        console.error("Erro ao carregar dados do admin", err);
    }
}

// --- User Functions ---
async function loadUserDeliveries() {
    try {
        const res = await fetch(`${API_BASE}/deliveries/user/${currentUser.id}`);
        const deliveries = await res.json();
        
        entregasList.innerHTML = '';
        if(deliveries.length === 0) {
            entregasList.innerHTML = '<p class="empty-state">Nenhuma entrega pendente para devolução.</p>';
            return;
        }

        deliveries.forEach(d => {
            const card = document.createElement('div');
            card.className = 'card glass-panel entrega-card';
            const data = new Date(d.data_hora).toLocaleString('pt-BR');
            card.innerHTML = `
                <div class="entrega-info">
                    <h3>ID Entrega: #${d.id}</h3>
                    <p>Tipo: <strong style="text-transform: capitalize">${d.tipo_pano}</strong></p>
                    <p>Quantidade Recebida: ${d.quantidade_entregue}</p>
                    <p>Data: ${data}</p>
                </div>
                <button class="btn-primary" style="width: auto" onclick="startReturnProcess(${d.id}, ${d.quantidade_entregue})">
                    Iniciar Devolução
                </button>
            `;
            entregasList.appendChild(card);
        });
    } catch (err) {
        console.error("Erro ao carregar entregas", err);
        entregasList.innerHTML = '<p class="error-text">Falha ao carregar dados.</p>';
    }
}

async function startReturnProcess(entregaId, qtyExpected) {
    try {
        const res = await fetch(`${API_BASE}/returns/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entrega_id: entregaId })
        });
        
        if(res.ok) {
            // UI Transition
            entregasView.classList.add('hidden');
            sensorView.classList.remove('hidden');
            expectedCountEl.innerText = qtyExpected;
            currentCountEl.innerText = '0';
            
            // Start Polling
            pollInterval = setInterval(pollSensorStatus, 1000);

            // Bind Stop Button
            btnFinalizarScanner.onclick = () => stopReturnProcess(entregaId);
        } else {
            alert('Falha ao iniciar processo. Verifique o sensor.');
        }
    } catch (err) {
        console.error(err);
    }
}

async function pollSensorStatus() {
    try {
        const res = await fetch(`${API_BASE}/returns/status`);
        const data = await res.json();
        currentCountEl.innerText = data.count || '0';
    } catch (err) {
        console.error("Poll error", err);
    }
}

async function stopReturnProcess(entregaId) {
    // Stop Polling First
    if(pollInterval) clearInterval(pollInterval);

    try {
        // Send Stop signal and get final numbers
        const res = await fetch(`${API_BASE}/returns/stop`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entrega_id: entregaId })
        });
        
        const data = await res.json();
        
        // Update Result UI
        sensorView.classList.add('hidden');
        resultView.classList.remove('hidden');
        
        resEsperado.innerText = data.esperado;
        resLido.innerText = data.contado;

        if (data.divergente) {
            resultadoTitle.innerText = "Atenção: Diferença Encontrada";
            resultadoTitle.style.color = "var(--danger)";
            resultadoMessage.innerText = `Você devolveu ${data.contado} panos, mas recebeu ${data.esperado}. A diferença de ${data.diferenca > 0 ? '+' : ''}${data.diferenca} foi registrada no sistema.`;
        } else {
            resultadoTitle.innerText = "Devolução Concluída";
            resultadoTitle.style.color = "var(--success)";
            resultadoMessage.innerText = "Muito obrigado! As quantidades conferem perfeitamente.";
        }

        // Tenta atualizar a lista de Devoluções em background silenciosamente!
        if (typeof loadAdminData === 'function') {
            loadAdminData();
        }

    } catch (err) {
        console.error(err);
        alert('Erro ao finalizar. Tente novamente.');
        // Resume polling if failed? Better to just fail safe and let admin adjust.
    }
}

// Global modal helper for Admin
function openEditModal(user) {
    if(!user) return;
    
    document.getElementById('editModal').classList.remove('hidden');
    document.getElementById('editUserId').value = user.id;
    document.getElementById('editCpf').value = user.cpf;
    document.getElementById('editNome').value = user.nome;
    document.getElementById('editPosicao').value = user.posicao || "P1";
    document.getElementById('editTech').value = user.tecnologia || "interior";
    
    const panos = (user.panos_permitidos || "").split(',');
    document.getElementById('editSontara').checked = panos.includes('sontara');
    document.getElementById('editSocosat').checked = panos.includes('socosat');
}

function renderLogsTable() {
    const tabelaLogs = document.getElementById('tabelaLogs');
    if(!tabelaLogs) return;
    const tbody = tabelaLogs.querySelector('tbody');
    tbody.innerHTML = '';
    
    let sortedLogs = [...(window.currentLogs || [])];
    
    if (window.logsSortMode === 'diff_desc') {
        sortedLogs.sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca));
    } else {
        // default: date_desc, then diff_desc
        sortedLogs.sort((a, b) => {
            const dateAStr = new Date(a.data_hora).toISOString().split('T')[0];
            const dateBStr = new Date(b.data_hora).toISOString().split('T')[0];
            
            if (dateAStr !== dateBStr) {
                return dateBStr.localeCompare(dateAStr); // Newest day first
            }
            // Same day: highest divergence first
            return Math.abs(b.diferenca) - Math.abs(a.diferenca);
        });
    }

    sortedLogs.forEach(log => {
        const user = window.cachedUsers ? window.cachedUsers.find(u => u.id === log.user_id) : null;
        const userCpf = user ? user.cpf : log.user_id;

        const tr = document.createElement('tr');
        const data = new Date(log.data_hora).toLocaleString('pt-BR');
        const statusBadge = log.diferenca === 0 
            ? `<span class="badge ok">Processos ok</span>` 
            : `<span class="badge divergent">${log.diferenca > 0 ? '+'+log.diferenca : log.diferenca} divergência</span>`;

        tr.innerHTML = `
            <td>${data}</td>
            <td>${userCpf}</td>
            <td>${log.entrega_id}</td>
            <td>${log.quantidade_recebida}</td>
            <td>${log.quantidade_devolvida}</td>
            <td><strong>${log.diferenca}</strong></td>
            <td>${statusBadge}</td>
        `;
        tbody.appendChild(tr);
    });
}
