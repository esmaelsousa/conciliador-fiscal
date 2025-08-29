// Arquivo: worker.js

// **CORREÇÃO PRINCIPAL**: Carrega a biblioteca da pasta local, não da internet.
importScripts('papaparse.min.js');

self.onmessage = (event) => {
    const { type } = event.data;
    if (type === 'compare') {
        handleComparison(event.data);
    }
};

async function handleComparison(data) {
    try {
        const { sefazFile, comparisonFile, comparisonType, columnMapping } = data;
        self.postMessage({ type: 'progress', data: { percentage: 10, text: 'Lendo arquivo SEFAZ...' } });
        const sefazData = await parseCsvFile(sefazFile);
        self.postMessage({ type: 'progress', data: { percentage: 40, text: 'Lendo arquivo de comparação...' } });
        let comparisonData;
        if (comparisonType === 'csv') {
            comparisonData = await parseCsvFile(comparisonFile);
        } else {
            comparisonData = parseSpedFile(comparisonFile);
        }
        self.postMessage({ type: 'progress', data: { percentage: 70, text: 'Comparando dados...' } });
        const results = compareData(sefazData, comparisonData, comparisonType, columnMapping);
        self.postMessage({ type: 'progress', data: { percentage: 100, text: 'Concluído!' } });
        self.postMessage({ type: 'result', data: results });
    } catch (error) {
        self.postMessage({ type: 'error', error: error.message || 'Erro desconhecido no worker' });
    }
}

function parseCsvFile(file) {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true, skipEmptyLines: true, encoding: "ISO-8859-1", worker: false,
            complete: (results) => {
                if (results.data && results.data.length > 0) { resolve(results.data); }
                else { reject(new Error(`Arquivo CSV '${file.name}' está vazio ou em formato inválido.`)); }
            },
            error: (err) => { reject(new Error(`Erro ao ler CSV '${file.name}': ${err.message}`)); }
        });
    });
}

function parseSpedFile(file) {
    try {
        const reader = new FileReaderSync();
        const content = reader.readAsText(file, 'ISO-8859-1');
        const lines = content.split(/\r?\n/);
        const notes = new Set();
        lines.forEach(line => {
            if (line.startsWith('|C100|')) {
                const fields = line.split('|');
                if (fields[2] === '0') { 
                    const key = (fields[9] || '').replace(/\D/g, '');
                    if (key && key.length === 44) { notes.add(key); }
                }
            }
        });
        return { notes: Array.from(notes) };
    } catch (e) { throw new Error(`Erro fatal ao ler arquivo SPED: ${e.message}`); }
}

function compareData(sefazNotes, comparisonData, comparisonType, columnMapping) {
    const sefazKeys = findColumnMappings(sefazNotes[0]);
    let comparisonKeys = new Set();
    if (comparisonType === "sped") {
        comparisonKeys = new Set(comparisonData.notes);
    } else {
        if (!columnMapping) throw new Error("Mapeamento de colunas CSV não foi definido.");
        comparisonData.forEach(row => {
            const key = normalizeAccessKey(row[columnMapping.key]);
            if (key) { comparisonKeys.add(key); }
        });
    }
    const missingNotes = sefazNotes.filter(row => {
        const key = normalizeAccessKey(row[sefazKeys.key]);
        return key && key.length === 44 && !comparisonKeys.has(key);
    }).map(row => ({
        numero: row[sefazKeys.number] || "N/A",
        fornecedor: row[sefazKeys.supplier] || "N/A",
        data: row[sefazKeys.date] || "N/A",
        chave: normalizeAccessKey(row[sefazKeys.key]),
        valor: normalizeValue(row[sefazKeys.value])
    }));
    return {
        missingNotes,
        totalSefaz: sefazNotes.length,
        totalComparison: comparisonType === "sped" ? comparisonData.notes.length : comparisonData.length,
        totalValue: missingNotes.reduce((sum, note) => sum + note.valor, 0)
    };
}
function findColumnMappings(o){if(!o)throw new Error("Não foi possível encontrar cabeçalhos do arquivo SEFAZ.");const t=Object.keys(o);return{key:findKey(t,["chave"]),number:findKey(t,["numero","número"]),supplier:findKey(t,["emitente","fornecedor","razao social"]),date:findKey(t,["emissao","data"]),value:findKey(t,["valor"])}}
function findKey(k,p){for(const n of p){const f=k.find(y=>y.toLowerCase().includes(n));if(f)return f}return k[0]}
function normalizeAccessKey(k){return typeof k==="string"?k.replace(/\D/g,""):""}
function normalizeValue(v){if(typeof v!=="string"||!v)return 0;const c=v.replace(/\./g,"").replace(/,/,".").trim(),n=parseFloat(c);return isNaN(n)?0:n}