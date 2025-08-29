// Arquivo: main.js
const elements = {
    sefazFile: document.getElementById('sefazFile'),
    comparisonFile: document.getElementById('comparisonFile'),
    compareBtn: document.getElementById('compareBtn'),
    clearBtn: document.getElementById('clearBtn'),
    sefazInfo: document.getElementById('sefazInfo'),
    comparisonInfo: document.getElementById('comparisonInfo'),
    progressContainer: document.getElementById('progressContainer'),
    progressBar: document.getElementById('progressBar'),
    progressText: document.getElementById('progressText'),
    resultsContent: document.getElementById('resultsContent'),
    placeholder: document.getElementById('placeholder'),
    columnMapModal: document.getElementById('columnMapModal'),
    mappingTable: document.getElementById('mappingTable'),
    confirmMapBtn: document.getElementById('confirmMapBtn'),
    cancelMapBtn: document.getElementById('cancelMapBtn'),
};

let sefazFileObj = null;
let comparisonFileObj = null;
let userColumnMapping = null;
let worker = null;

function initializeApp() {
    try {
        worker = new Worker('worker.js');
        worker.onmessage = (event) => {
            const { type, data, error } = event.data;
            if (type === 'progress') { showProgress(data.percentage, data.text); }
            else if (type === 'result') { displayResults(data); finalizeProcess(); }
            else if (type === 'error') {
                const errorMessage = error || "Erro desconhecido retornado pelo worker.";
                showError(`ERRO: ${errorMessage}`);
                finalizeProcess();
            }
        };
        worker.onerror = (e) => {
            showError(`ERRO CRÍTICO NO WORKER: ${e.message}. Verifique o arquivo worker.js.`);
            disableApp();
        };
        attachEventListeners();
    } catch (e) {
        showError("ERRO CRÍTICO: Não foi possível criar o Web Worker. Verifique se você está executando a partir de um servidor local (http://localhost) e não de um arquivo (file:///), pois os navegadores bloqueiam esta funcionalidade por segurança.");
        disableApp();
    }
}

function disableApp() {
    elements.sefazFile.disabled = true;
    elements.comparisonFile.disabled = true;
    elements.compareBtn.disabled = true;
    elements.clearBtn.disabled = true;
    document.querySelectorAll('input[name="comparisonType"]').forEach(radio => radio.disabled = true);
    elements.compareBtn.textContent = 'APLICAÇÃO DESABILITADA';
    elements.compareBtn.classList.remove('bg-blue-600', 'hover:bg-blue-700');
    elements.compareBtn.classList.add('bg-gray-500', 'cursor-not-allowed');
}

function attachEventListeners() {
    elements.sefazFile.addEventListener('change', (e) => handleFileChange(e, 'sefaz'));
    elements.comparisonFile.addEventListener('change', (e) => handleFileChange(e, 'comparison'));
    elements.compareBtn.addEventListener('click', handleCompare);
    elements.clearBtn.addEventListener('click', handleClear);
    document.querySelectorAll('input[name="comparisonType"]').forEach(radio => {
        radio.addEventListener('change', () => {
            elements.comparisonFile.value = '';
            handleFileChange({ target: { files: [] } }, 'comparison');
        });
    });
    elements.confirmMapBtn.addEventListener('click', () => {
        userColumnMapping = {};
        const selects = elements.mappingTable.querySelectorAll('select');
        selects.forEach(select => { userColumnMapping[select.dataset.field] = select.value; });
        elements.columnMapModal.classList.add('hidden');
        updateButtonState();
    });
    elements.cancelMapBtn.addEventListener('click', () => {
        elements.columnMapModal.classList.add('hidden');
        elements.comparisonFile.value = '';
        handleFileChange({ target: { files: [] } }, 'comparison');
    });
}

function handleFileChange(event, fileType) {
    const file = event.target.files[0];
    const infoEl = fileType === 'sefaz' ? elements.sefazInfo : elements.comparisonInfo;
    if (file) {
        infoEl.textContent = `${file.name} (${formatFileSize(file.size)})`;
        infoEl.classList.remove('hidden');
        if (fileType === 'sefaz') { sefazFileObj = file; } else {
            comparisonFileObj = file;
            const selectedType = document.querySelector('input[name="comparisonType"]:checked').value;
            if (selectedType === 'csv') {
                Papa.parse(file, { preview: 1, complete: (results) => {
                    if (results.data && results.data[0]) {
                        openColumnMapper(results.data[0]);
                    } else {
                        showError("Arquivo CSV de sistema parece vazio ou mal formatado.");
                    }
                }});
            }
        }
    } else {
        infoEl.textContent = '';
        infoEl.classList.add('hidden');
        if (fileType === 'sefaz') sefazFileObj = null;
        else { comparisonFileObj = null; userColumnMapping = null; }
    }
    updateButtonState();
}

function handleCompare() {
    if (!worker) { showError("ERRO: O motor de processamento não está ativo."); return; }
    if (!sefazFileObj || !comparisonFileObj) { showError("Por favor, selecione os dois arquivos antes de comparar."); return; }
    elements.compareBtn.disabled = true;
    elements.clearBtn.disabled = true;
    showProgress(0, 'Iniciando conciliação...');
    const comparisonType = document.querySelector('input[name="comparisonType"]:checked').value;
    const messagePayload = { type: 'compare', sefazFile: sefazFileObj, comparisonFile: comparisonFileObj, comparisonType, columnMapping: userColumnMapping };
    worker.postMessage(messagePayload);
}

function handleClear() {
    sefazFileObj = null; comparisonFileObj = null; userColumnMapping = null;
    elements.sefazFile.value = ''; elements.comparisonFile.value = '';
    elements.sefazInfo.classList.add('hidden'); elements.comparisonInfo.classList.add('hidden');
    elements.resultsContent.innerHTML = ''; elements.resultsContent.classList.add('hidden');
    elements.placeholder.innerHTML = '<p>Os resultados da sua conciliação aparecerão aqui.</p>';
    hideProgress();
    updateButtonState();
}

function updateButtonState() {
    const hasFiles = sefazFileObj && comparisonFileObj;
    const isCsvReady = document.querySelector('input[name="comparisonType"]:checked').value !== 'csv' || userColumnMapping;
    elements.compareBtn.disabled = !(hasFiles && isCsvReady);
}

function finalizeProcess() { elements.compareBtn.disabled = false; elements.clearBtn.disabled = false; hideProgress(); }
function openColumnMapper(h){const f={key:"Chave de Acesso",number:"Número da Nota",supplier:"Fornecedor/Emitente",date:"Data de Emissão",value:"Valor da Nota"};let t="";for(const[e,l]of Object.entries(f)){const o=h.map(s=>`<option value="${s}" ${s.toLowerCase().includes(e)?"selected":""}>${s}</option>`).join("");t+=`<div class="grid grid-cols-2 items-center gap-4"><label class="font-semibold text-slate-700">${l}:</label><select data-field="${e}" class="w-full p-2 border border-slate-300 rounded-md"><option value="">Selecione...</option>${o}</select></div>`}elements.mappingTable.innerHTML=t;elements.columnMapModal.classList.remove("hidden")}
function formatFileSize(b){if(b===0)return"0 Bytes";const k=1024,s=["Bytes","KB","MB"],i=Math.floor(Math.log(b)/Math.log(k));return parseFloat((b/Math.pow(k,i)).toFixed(2))+" "+s[i]}
function showProgress(p,t){elements.progressContainer.classList.remove("hidden");elements.progressBar.style.width=`${p}%`;elements.progressText.textContent=t}
function hideProgress(){elements.progressContainer.classList.add("hidden")}
function showError(m){elements.placeholder.innerHTML=`<p class="text-red-600 font-semibold">${m}</p>`;elements.placeholder.classList.remove("hidden");elements.resultsContent.classList.add("hidden")}
function displayResults(r){elements.resultsContent.classList.remove("hidden");let t="";t+=`<div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6"><div class="bg-red-50 p-4 rounded-xl border border-red-200"><h3 class="font-semibold text-red-700">Notas Ausentes</h3><p class="text-3xl font-bold text-red-900">${r.missingNotes.length}</p></div><div class="bg-yellow-50 p-4 rounded-xl border border-yellow-200"><h3 class="font-semibold text-yellow-700">Valor Total Ausente</h3><p class="text-2xl font-bold text-yellow-900">${r.totalValue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p></div><div class="bg-blue-50 p-4 rounded-xl border border-blue-200"><h3 class="font-semibold text-blue-700">Total SEFAZ / Sistema</h3><p class="text-2xl font-bold text-blue-900">${r.totalSefaz} / ${r.totalComparison}</p></div></div>`;if(r.missingNotes.length>0){t+=`<div class="mb-4 flex justify-between items-center"><h2 class="text-2xl font-bold text-slate-700">Detalhes</h2><div class="flex gap-2"><button id="downloadCsvBtn" class="btn-secondary text-sm">Download CSV</button><button id="downloadPdfBtn" class="btn-primary text-sm">Download PDF</button></div></div><div class="overflow-x-auto max-h-[500px]"><table class="min-w-full bg-white border border-slate-200 rounded-lg"><thead class="bg-slate-100 sticky top-0"><tr><th class="p-3 text-left font-semibold">Número</th><th class="p-3 text-left font-semibold">Fornecedor</th><th class="p-3 text-left font-semibold">Data</th><th class="p-3 text-left font-semibold">Valor</th><th class="p-3 text-left font-semibold">Chave</th></tr></thead><tbody>`;r.missingNotes.forEach(e=>{t+=`<tr class="hover:bg-slate-50 border-t"><td class="p-3">${e.numero}</td><td class="p-3">${e.fornecedor}</td><td class="p-3">${e.data}</td><td class="p-3 font-medium">${e.valor.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</td><td class="p-3 text-xs break-all">${e.chave}</td></tr>`});t+=`</tbody></table></div>`}else{t+=`<div class="text-center p-8 bg-green-50 rounded-xl border-2 border-green-200"><h2 class="text-2xl font-bold text-green-800 mb-2">Parabéns!</h2><p class="text-green-700">Nenhuma nota fiscal ausente foi encontrada.</p></div>`}elements.resultsContent.innerHTML=t;if(r.missingNotes.length>0){document.getElementById("downloadPdfBtn").addEventListener("click",()=>generatePDF(r.missingNotes));document.getElementById("downloadCsvBtn").addEventListener("click",()=>generateCSV(r.missingNotes))}}
function generatePDF(m){const{jsPDF:t}=window.jspdf,e=new t({orientation:"landscape"});e.setFontSize(18);e.text("Relatório de Conciliação Fiscal",14,22);const l=["Número","Fornecedor","Data","Valor","Chave"],o=m.map(s=>[s.numero,s.fornecedor,s.data,s.valor.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),s.chave]);e.autoTable({head:[l],body:o,startY:30,theme:"striped",headStyles:{fillColor:[44,62,80]}});e.save(`relatorio_notas_ausentes.pdf`)}
function generateCSV(m){let t="data:text/csv;charset=utf-8,";t+="Numero;Fornecedor;Data;Valor;Chave\r\n";m.forEach(e=>{const l=e.valor.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/\./g,"").replace(",",".");t+=`${[e.numero,`"${e.fornecedor.replace(/"/g,'""')}"`,e.data,l,`'${e.chave}`].join(";")}\r\n`});const e=encodeURI(t),l=document.createElement("a");l.setAttribute("href",e);l.setAttribute("download",`relatorio_notas_ausentes.csv`);document.body.appendChild(l);l.click();document.body.removeChild(l)}

initializeApp();