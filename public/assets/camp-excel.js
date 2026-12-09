function createCampExcel(toast, toLatin, formatDateValue) {
    let excelLoading;
    async function loadExcel() {
        if (typeof XLSX !== 'undefined') return true;
        if (!excelLoading) {
            excelLoading = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = '/assets/vendor/sheetjs/xlsx.full.min.js';
                script.onload = resolve;
                script.onerror = () => { script.remove(); reject(new Error('Excel download failed')); };
                document.head.appendChild(script);
            }).catch(error => {
                excelLoading = null;
                console.error(error);
            });
        }
        await excelLoading;
        if (typeof XLSX !== 'undefined') return true;
        toast('❌ تعذر تحميل مكتبة Excel. تحقق من الاتصال وحاول مرة أخرى.', 'err');
        return false;
    }

    function workbookSheet(headers, rows) {
        const sheet = XLSX.utils.aoa_to_sheet([headers]);
        rows.forEach((row,r) => headers.forEach((heading,c) => {
            const input = row?.[c];
            if (input === undefined || input === null || input === '') return;
            const h = String(heading), raw = String(input).trim();
            const digits = toLatin(raw).replace(/٫/g,'.').replace(/٬/g,',');
            const isDate = /تاريخ|ميلاد|^ينتهي$|^الوقت$/.test(h);
            const identifier = /هوية|هويه|جوال|هاتف/.test(h);
            const amount = /عدد|الكمية|مبلغ|مدفوع|رصيد|متبق|قيمة|إجمالي|مجموع|العمر|ذكر|أنثى|انثى|ذوو الإعاقة|أمراض مزمنة|الأفراد|^أفراد$|عدد الأسر|^الوارد$|^الصادر$|^الفرق$|^#$/.test(h);
            let cell = {t:'s',v:raw};
            if (isDate) {
                let date = input instanceof Date ? input : null;
                if (!date && h==='الوقت') {
                    const time=digits.match(/^(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2}):(\d{2}):(\d{2})$/);
                    if (time) date=new Date(+time[3],+time[2]-1,+time[1],+time[4],+time[5],+time[6]);
                }
                const value = date ? '' : formatDateValue(input);
                const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
                const d = date || (parts && new Date(+parts[3], +parts[2]-1, +parts[1]));
                if (d && !isNaN(+d) && (!parts || (d.getMonth()+1 === +parts[2] && d.getDate()=== +parts[1]))) cell = {t:'d',v:d,z:h==='الوقت'?'dd/mm/yyyy hh:mm:ss':'dd/mm/yyyy'};
            } else if (identifier && /^\d{1,15}$/.test(digits)) {
                cell = {t:'n',v:Number(digits),z:'0'.repeat(digits.length)};
            } else if (!identifier && (typeof input === 'number' || amount)) {
                const value = digits.replace(/\s*₪\s*$/,'');
                if (/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) cell = {t:'n',v:Number(value.replace(/,/g,''))};
            }
            sheet[XLSX.utils.encode_cell({r:r+1,c})] = cell;
        }));
        sheet['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0},e:{r:rows.length,c:headers.length-1}});
        return sheet;
    }
    async function exportRowsToExcel(headers, rows, filename, sheetName) {
        if (!rows.length) { toast('⚠️ لا توجد بيانات لتصديرها.'); return; }
        if (!await loadExcel()) return;
        const ws = workbookSheet(headers, rows);
        ws['!cols'] = headers.map((h,i) => {
            let max = String(h).length;
            for (let j=0; j<Math.min(rows.length,500); j++) max=Math.max(max,String(rows[j]?.[i] ?? '').length);
            return {wch:Math.min(Math.max(max+2,12),40)};
        });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, sheetName || 'البيانات');
        XLSX.writeFile(wb, filename || 'export.xlsx', {bookType:'xlsx'});
    }

    return {loadExcel, workbookSheet, exportRowsToExcel};
}
