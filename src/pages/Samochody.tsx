
import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Car, FileText, MapPin, UploadCloud, Search, Calendar, Eye, CheckCircle, AlertCircle } from 'lucide-react';
import { Samochod, RaportGPS, PunktGPS } from '@/types';
import { Calendar as UiCalendar } from '@/components/ui/calendar';
import { addDays, eachDayOfInterval, format, isWithinInterval, parseISO, startOfMonth, endOfMonth, isSameMonth, addMonths, compareAsc } from 'date-fns';

const API = 'http://localhost:3000/api';

const Samochody: React.FC = () => {
  console.log('🔄 Komponent Samochody się renderuje');
  
  const [samochody, setSamochody] = useState<Samochod[]>([]);
  const [wybranySamochod, setWybranySamochod] = useState<Samochod | null>(null);
  const [raporty, setRaporty] = useState<RaportGPS[]>([]);
  const [wybranyRaport, setWybranyRaport] = useState<RaportGPS | null>(null);
  const [punkty, setPunkty] = useState<PunktGPS[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchCar, setSearchCar] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  
  // Nowe stany dla importu CSV
  const [step, setStep] = useState(1); // 1 = upload, 2 = parsowanie
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [csvContent, setCsvContent] = useState<string | null>(null);
  const [parsedData, setParsedData] = useState<{
    validRows: Array<{ data: { id: string } }>;
    invalidRows: Array<{ line: number; reason: string; missingFields?: string[] }>;
    summary: {
      totalRows: number;
      validRows: number;
      invalidRows: number;
      dateRange: { minDate: string; maxDate: string };
      pojazdId: number;
    };
    parser?: string;
    success?: boolean;
  } | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [showPreview, setShowPreview] = useState(false); // Nowy stan dla modalu
  const [availableParsers, setAvailableParsers] = useState<Array<{
    name: string;
    description: string;
    supportedFormats: string[];
  }>>([]);
  
  // Dodaję nowy stan na potrzeby kalendarza
  const [calendarMonth, setCalendarMonth] = useState<Date | undefined>(undefined);
  const [calendarDays, setCalendarDays] = useState<{ [date: string]: 'filled' | 'empty' }>({});
  const [selectedMonth, setSelectedMonth] = useState<Date | null>(null);
  const [availableMonths, setAvailableMonths] = useState<Date[]>([]);



  // Pobierz samochody i parsery przy starcie
  useEffect(() => {
    fetch(`${API}/samochody`)
      .then(res => res.json())
      .then(setSamochody);
    
    fetch(`${API}/parsers`)
      .then(res => res.json())
      .then(data => setAvailableParsers(data.parsers || []))
      .catch(err => console.warn('Nie udało się pobrać parserów:', err));
  }, []);

  // Pobierz raporty gdy wybrano samochód
  useEffect(() => {
    if (wybranySamochod) {
      // Zamykamy poprzedni raport przy zmianie samochodu
      setWybranyRaport(null);
      setPunkty([]);
      
      setLoading(true);
      fetch(`${API}/samochody/${wybranySamochod.id}/raporty`)
        .then(res => res.json())
        .then(setRaporty)
        .finally(() => setLoading(false));
    }
  }, [wybranySamochod]);

  // Pobierz punkty gdy wybrano raport
  useEffect(() => {
    if (wybranyRaport) {
      setLoading(true);
      fetch(`${API}/raporty/${wybranyRaport.id}/punkty`)
        .then(res => res.json())
        .then(setPunkty)
        .finally(() => setLoading(false));
    }
  }, [wybranyRaport]);



  // Funkcja do wyliczania pokrytych dni po zmianie raportów
  useEffect(() => {
    if (!wybranySamochod || !raporty.length) {
      setCalendarDays({});
      setSelectedMonth(startOfMonth(new Date()));
      setAvailableMonths([]);
      return;
    }
    // Wyznacz zakres dat
    let minDate = null;
    let maxDate = null;
    raporty.forEach(r => {
      const start = parseISO(r.data_poczatkowa);
      const end = parseISO(r.data_koncowa);
      if (!minDate || start < minDate) minDate = start;
      if (!maxDate || end > maxDate) maxDate = end;
    });
    if (!minDate || !maxDate) {
      setCalendarDays({});
      setSelectedMonth(startOfMonth(new Date()));
      setAvailableMonths([]);
      return;
    }
    // Zbuduj mapę dni z danymi GPS
    const allDays = eachDayOfInterval({ start: minDate, end: maxDate });
    const daysMap: { [date: string]: 'filled' | 'empty' } = {};
    allDays.forEach(day => {
      // Czy ten dzień jest pokryty przez któryś raport?
      const covered = raporty.some(r => {
        const start = parseISO(r.data_poczatkowa);
        const end = parseISO(r.data_koncowa);
        return isWithinInterval(day, { start, end });
      });
      daysMap[format(day, 'yyyy-MM-dd')] = covered ? 'filled' : 'empty';
    });
    setCalendarDays(daysMap);
    // Wylicz wszystkie miesiące w zakresie (nie tylko te z danymi)
    const monthsSet = new Set<string>();
    allDays.forEach(day => {
      monthsSet.add(format(day, 'yyyy-MM'));
    });
    const monthsArr = Array.from(monthsSet).sort().map(m => parseISO(m + '-01'));
    setAvailableMonths(monthsArr);
    // Ustaw na najnowszy miesiąc z danych GPS
    setSelectedMonth(monthsArr[monthsArr.length - 1] || startOfMonth(new Date()));
    setCalendarMonth(minDate);
  }, [wybranySamochod, raporty]);

  // Etap 1: Upload pliku i podgląd
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setSelectedFile(file);
    setProcessing(true);
    
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const res = await fetch(`${API}/preview-csv`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setCsvContent(data.content);
        setStep(1);
      } else {
        const err = await res.json();
        alert('Błąd podglądu: ' + (err.error || 'Nieznany błąd'));
      }
    } catch (err) {
      alert('Błąd połączenia z serwerem');
    } finally {
      setProcessing(false);
    }
  };

  // Podgląd CSV w modalu
  const handleShowPreview = () => {
    if (csvContent) {
      setShowPreview(true);
    }
  };

  // Etap 2: Parsowanie CSV
  const handleParseCSV = async () => {
    if (!selectedFile) return;
    
    setProcessing(true);
    setImportStatus(null);
    
    const formData = new FormData();
    formData.append('file', selectedFile);
    
    try {
      const res = await fetch(`${API}/parse-csv`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setParsedData(data);
        setStep(2);
      } else {
        const err = await res.json();
        setImportStatus('Błąd parsowania: ' + (err.error || 'Nieznany błąd'));
      }
    } catch (err) {
      setImportStatus('Błąd połączenia z serwerem');
    } finally {
      setProcessing(false);
    }
  };



    // Deduplikuj bazę danych
  const handleDeduplicateDatabase = async () => {
    console.log('🔍 Kliknięto deduplikację, wybranySamochod:', wybranySamochod);
    
    if (!wybranySamochod) {
      setImportStatus('Wybierz samochód przed deduplikacją');
      return;
    }
    
    setProcessing(true);
    setImportStatus('Rozpoczynam deduplikację...');
    console.log('🔄 Rozpoczynam deduplikację dla vehicleId:', wybranySamochod.vehicle_id || wybranySamochod.id.toString());
    
    try {
      const res = await fetch(`${API}/deduplicate-database`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: wybranySamochod.vehicle_id || wybranySamochod.id.toString(),
          strategy: 'remove'
        })
      });
      
      if (res.ok) {
        const data = await res.json();
        console.log('✅ Deduplikacja udana:', data);
        let message = `Sukces! ${data.message}.`;
        if (data.removedDuplicates > 0) {
          message += ` Usunięto ${data.removedDuplicates} duplikatów.`;
        }
        if (data.removedEmptyReports > 0) {
          message += ` Usunięto ${data.removedEmptyReports} pustych raportów.`;
        }
        if (data.totalRemoved === 0) {
          message += ` Brak duplikatów do usunięcia.`;
        }
        setImportStatus(message);
        
        // Odśwież listę raportów
        if (wybranySamochod) {
          fetch(`${API}/samochody/${wybranySamochod.id}/raporty`)
            .then(res => res.json())
            .then(setRaporty);
        }
      } else {
        const err = await res.json();
        console.log('❌ Błąd deduplikacji:', err);
        setImportStatus('Błąd deduplikacji: ' + (err.error || 'Nieznany błąd'));
      }
    } catch (err) {
      console.log('❌ Błąd połączenia podczas deduplikacji:', err);
      setImportStatus('Błąd połączenia z serwerem');
    } finally {
      setProcessing(false);
    }
  };

  // Usuń puste raporty
  const handleCleanEmptyReports = async () => {
    if (!wybranySamochod) {
      setImportStatus('Wybierz samochód przed czyszczeniem');
      return;
    }
    
    setProcessing(true);
    setImportStatus(null);
    
    try {
      const res = await fetch(`${API}/clean-empty-reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: wybranySamochod.vehicle_id || wybranySamochod.id.toString()
        })
      });
      
      if (res.ok) {
        const data = await res.json();
        setImportStatus(`Sukces! ${data.message}. Usunięto ${data.removedCount} pustych raportów.`);
        
        // Odśwież listę raportów
        if (wybranySamochod) {
          fetch(`${API}/samochody/${wybranySamochod.id}/raporty`)
            .then(res => res.json())
            .then(setRaporty);
        }
      } else {
        const err = await res.json();
        setImportStatus('Błąd czyszczenia: ' + (err.error || 'Nieznany błąd'));
      }
    } catch (err) {
      setImportStatus('Błąd połączenia z serwerem');
    } finally {
      setProcessing(false);
    }
  };

  // Etap 3: Import do bazy (batch)
  const handleImportToDatabase = async () => {
    if (!parsedData || !parsedData.validRows || parsedData.validRows.length === 0) return;
    setProcessing(true);
    setImportStatus(null);
    try {
      const res = await fetch(`${API}/import-csv-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          records: parsedData.validRows.map((row) => row.data)
        })
      });
      if (res.ok) {
        const data = await res.json();
        setImportStatus(`Sukces! Zaimportowano ${data.liczba_punktow} punktów GPS.`);
        // Reset form
        setStep(1);
        setSelectedFile(null);
        setCsvContent(null);
        setParsedData(null);
        // Odśwież listę raportów jeśli wybrany samochód
        if (wybranySamochod) {
          fetch(`${API}/samochody/${wybranySamochod.id}/raporty`)
            .then(res => res.json())
            .then(setRaporty);
        }
      } else {
        const err = await res.json();
        setImportStatus('Błąd importu: ' + (err.error || 'Nieznany błąd'));
      }
    } catch (err) {
      setImportStatus('Błąd połączenia z serwerem');
    } finally {
      setProcessing(false);
    }
  };

  // Reset form
  const handleReset = () => {
    setStep(1);
    setSelectedFile(null);
    setCsvContent(null);
    setParsedData(null);
    setImportStatus(null);
  };

  // Filtrowanie samochodów po numerze rejestracyjnym lub vehicle_id
  const filteredCars = samochody.filter(s =>
    s.numer_rejestracyjny.toLowerCase().includes(searchCar.toLowerCase()) ||
    (s.vehicle_id && s.vehicle_id.toLowerCase().includes(searchCar.toLowerCase()))
  );

  // Filtrowanie raportów po zakresie dat
  const filteredRaports = raporty.filter(r => {
    const from = dateFrom ? new Date(dateFrom) : null;
    const to = dateTo ? new Date(dateTo) : null;
    const dataPocz = new Date(r.data_poczatkowa);
    if (from && dataPocz < from) return false;
    if (to && dataPocz > to) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-slate-900">Samochody i raporty GPS</h1>

      {/* Import CSV - Etap 1: Upload i podgląd */}
      {step === 1 && (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <UploadCloud className="w-5 h-5" />
            <span>Importuj plik CSV z punktami GPS</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
            <div className="space-y-4">
              {/* Informacja o dostępnych parserach */}
              {availableParsers.length > 0 && (
                <div className="bg-blue-50 p-4 rounded border border-blue-200">
                  <h4 className="font-semibold text-blue-800 mb-2">Dostępne parsery CSV:</h4>
                  <div className="space-y-2">
                    {availableParsers.map((parser, idx) => (
                      <div key={idx} className="text-sm">
                        <div className="font-semibold text-blue-700">{parser.name}</div>
                        <div className="text-gray-600">{parser.description}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          Obsługiwane formaty: {parser.supportedFormats.join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <input 
                type="file" 
                accept=".csv" 
                onChange={handleFileUpload}
                className="border rounded px-2 py-1" 
              />
              
              {processing && <div className="text-blue-600">Przetwarzanie pliku...</div>}
              
              {csvContent && (
                <div className="space-y-2">
                  <div className="text-sm text-gray-600">
                    Plik zawiera {csvContent.split('\n').length} linii
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={handleShowPreview}
                      className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                    >
                      Podgląd zawartości CSV
                    </button>
                    <button
                      onClick={handleParseCSV}
                      disabled={processing}
                      className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-400"
                    >
                      {processing ? 'Parsowanie...' : 'Parsuj CSV'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal z podglądem CSV */}
      {showPreview && csvContent && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg max-w-4xl max-h-96 overflow-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Podgląd zawartości CSV</h3>
              <button
                onClick={() => setShowPreview(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
            <pre className="text-xs bg-gray-100 p-4 rounded overflow-auto max-h-64">
              {csvContent}
            </pre>
          </div>
        </div>
      )}

      {/* Etap 2: Podsumowanie parsowania */}
      {step === 2 && parsedData && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <CheckCircle className="w-5 h-5" />
              <span>Etap 2: Podsumowanie parsowania CSV</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Podsumowanie */}
              <div className="bg-green-50 p-4 rounded border border-green-200">
                <h4 className="font-semibold text-green-800 mb-2">Podsumowanie:</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>Wszystkich wierszy: <span className="font-semibold">{parsedData.summary.totalRows}</span></div>
                  <div>Poprawnych wierszy: <span className="font-semibold text-green-600">{parsedData.summary.validRows}</span></div>
                  <div>Błędnych wierszy: <span className="font-semibold text-red-600">{parsedData.summary.invalidRows}</span></div>
                </div>
                {parsedData.parser && (
                  <div className="mt-2 text-sm">
                    <span className="font-semibold">Użyty parser:</span> <span className="text-blue-600">{parsedData.parser}</span>
                  </div>
                )}
                {/* Lista wykrytych pojazdów */}
                <div className="mt-2 text-sm">
                  <span className="font-semibold">Wykryte pojazdy w pliku:</span>
                  <ul className="list-disc ml-6">
                    {Object.entries(parsedData.validRows.reduce((acc: Record<string, number>, row) => {
                      const pid = row.data.id;
                      acc[pid] = (acc[pid] || 0) + 1;
                      return acc;
                    }, {})).map(([pid, count]) => (
                      <li key={pid}>ID pojazdu: <span className="font-semibold">{pid}</span> – {count} punktów</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Błędy parsowania */}
              {parsedData.invalidRows && parsedData.invalidRows.length > 0 && (
                <div className="bg-red-50 p-4 rounded border border-red-200">
                  <h4 className="font-semibold text-red-800 mb-2">Błędy parsowania ({parsedData.invalidRows.length}):</h4>
                  <div className="max-h-32 overflow-auto">
                    {parsedData.invalidRows.slice(0, 10).map((row, idx) => (
                      <div key={idx} className="text-sm text-red-700 mb-1">
                        Linia {row.line}: {row.reason}
                        {row.missingFields && (
                          <span className="text-xs text-red-600 ml-2">
                            Brakujące pola: {row.missingFields.join(', ')}
                          </span>
                        )}
                      </div>
                    ))}
                    {parsedData.invalidRows.length > 10 && (
                      <div className="text-sm text-red-600">
                        ... i {parsedData.invalidRows.length - 10} więcej błędów
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Przyciski akcji */}
              <div className="flex gap-2">
                <button
                  onClick={handleImportToDatabase}
                  disabled={processing || !parsedData.validRows || parsedData.validRows.length === 0}
                  className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                >
                  {processing ? 'Importowanie...' : 'Importuj do bazy danych'}
                </button>
                <button
                  onClick={handleReset}
                  className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
                >
                  Resetuj
                </button>
              </div>

              {/* Status importu */}
              {importStatus && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded">
                  {importStatus}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Wybór samochodu - na górze strony */}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-col md:flex-row items-start md:items-center space-y-2 md:space-y-0 md:space-x-2">
            <div className="flex items-center space-x-2">
              <Car className="w-5 h-5" />
              <span>Wybierz samochód</span>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full md:w-auto">
              <Search className="w-4 h-4 hidden sm:block" />
              <input
                type="text"
                placeholder="Szukaj po numerze rejestracyjnym lub GPS ID..."
                value={searchCar}
                onChange={e => setSearchCar(e.target.value)}
                className="border rounded px-2 py-1 text-sm w-full sm:w-auto"
              />
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {filteredCars.map(samochod => (
              <button
                key={samochod.id}
                className={`px-3 py-2 rounded border text-left text-sm ${wybranySamochod?.id === samochod.id ? 'bg-blue-100 border-blue-500' : 'bg-white border-gray-300'}`}
                onClick={() => setWybranySamochod(samochod)}
              >
                <div className="font-medium">{samochod.numer_rejestracyjny}</div>
                {samochod.vehicle_id && (
                  <div className="text-xs text-gray-600">GPS: {samochod.vehicle_id}</div>
                )}
              </button>
            ))}
            {filteredCars.length === 0 && <span className="text-muted-foreground">Brak samochodów</span>}
          </div>
        </CardContent>
      </Card>

      {/* Layout dwukolumnowy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        {/* Lewa kolumna: Raporty GPS */}
        <div>
          {wybranySamochod && (
            <Card className="h-full">
              <CardHeader>
                <div className="flex flex-col space-y-2">
                  <CardTitle className="flex items-center space-x-2">
                    <FileText className="w-5 h-5" />
                    <span className="text-sm md:text-base">
                      Raporty GPS dla: {wybranySamochod.numer_rejestracyjny}
                      {wybranySamochod.vehicle_id && (
                        <span className="text-xs md:text-sm text-gray-600 ml-2">(GPS: {wybranySamochod.vehicle_id})</span>
                      )}
                    </span>
                  </CardTitle>
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full md:w-auto">
                      <Calendar className="w-4 h-4" />
                      <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                        <input
                          type="date"
                          value={dateFrom}
                          onChange={e => setDateFrom(e.target.value)}
                          className="border rounded px-2 py-1 text-sm w-full sm:w-auto"
                          placeholder="Od..."
                        />
                        <span className="hidden sm:block">-</span>
                        <input
                          type="date"
                          value={dateTo}
                          onChange={e => setDateTo(e.target.value)}
                          className="border rounded px-2 py-1 text-sm w-full sm:w-auto"
                          placeholder="Do..."
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">

                      <button 
                        onClick={handleCleanEmptyReports}
                        disabled={processing}
                        className="px-3 py-2 bg-orange-600 text-white rounded hover:bg-orange-700 disabled:opacity-50 text-sm"
                      >
                        {processing ? 'Czyszczenie...' : 'Usuń puste raporty'}
                      </button>
                      <button 
                        onClick={handleDeduplicateDatabase}
                        disabled={processing}
                        className="px-3 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50 text-sm"
                      >
                        {processing ? 'Deduplikacja...' : 'Usuń duplikaty z bazy'}
                      </button>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="h-full">
                <div className={`h-full flex flex-col ${filteredRaports.length > 13 ? 'overflow-y-auto' : ''}`}>
                {loading && <div>Ładowanie...</div>}
                {!loading && (
                  <div className="flex flex-col gap-2 flex-1">
                    {filteredRaports.length === 0 && <div>Brak raportów GPS dla tego samochodu w wybranym zakresie dat.</div>}
                    {filteredRaports.map(raport => (
                      <button
                        key={raport.id}
                        className={`px-3 py-2 rounded border text-left text-sm ${wybranyRaport?.id === raport.id ? 'bg-green-100 border-green-500' : 'bg-white border-gray-300'}`}
                        onClick={() => setWybranyRaport(raport)}
                      >
                        <div className="font-semibold text-xs md:text-sm">Raport z {new Date(raport.data_poczatkowa).toLocaleString()} do {new Date(raport.data_koncowa).toLocaleString()}</div>
                        <div className="text-xs text-gray-500">Wgrano: {new Date(raport.data_wgrania).toLocaleString()}</div>
                      </button>
                    ))}
                  </div>
                )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Prawa kolumna: Linia czasu */}
        <div>
          {wybranySamochod && selectedMonth && (
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Calendar className="w-5 h-5" />
                  <span className="text-sm md:text-base">Linią czasu uzupełnienia danych GPS</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col items-start">
                  <div className="flex gap-4 mb-4">
                    <span className="inline-block w-3 h-3 md:w-4 md:h-4 bg-green-400 rounded-full mr-2"></span> 
                    <span className="text-xs md:text-sm">Uzupełnione</span>
                    <span className="inline-block w-3 h-3 md:w-4 md:h-4 bg-red-400 rounded-full mr-2"></span> 
                    <span className="text-xs md:text-sm">Puste</span>
                  </div>
                  {/* Pasek do zmiany miesiąca */}
                  <div className="flex items-center gap-2 mb-4 select-none w-full">
                    <button
                      className={`px-2 py-1 rounded hover:bg-gray-200 transition text-sm ${availableMonths.length > 0 && compareAsc(selectedMonth, availableMonths[0]) === 0 ? 'opacity-30 cursor-not-allowed' : ''}`}
                      onClick={() => {
                        const idx = availableMonths.findIndex(m => isSameMonth(m, selectedMonth));
                        if (idx > 0) setSelectedMonth(availableMonths[idx - 1]);
                      }}
                      disabled={availableMonths.length === 0 || compareAsc(selectedMonth, availableMonths[0]) === 0}
                      aria-label="Poprzedni miesiąc"
                    >
                      ◀
                    </button>
                    <span className="font-semibold text-sm md:text-base flex-1 text-center">
                      {format(selectedMonth, 'LLLL yyyy', { locale: undefined })}
                    </span>
                    <button
                      className={`px-2 py-1 rounded hover:bg-gray-200 transition text-sm ${availableMonths.length > 0 && compareAsc(selectedMonth, availableMonths[availableMonths.length - 1]) === 0 ? 'opacity-30 cursor-not-allowed' : ''}`}
                      onClick={() => {
                        const idx = availableMonths.findIndex(m => isSameMonth(m, selectedMonth));
                        if (idx < availableMonths.length - 1) setSelectedMonth(availableMonths[idx + 1]);
                      }}
                      disabled={availableMonths.length === 0 || compareAsc(selectedMonth, availableMonths[availableMonths.length - 1]) === 0}
                      aria-label="Następny miesiąc"
                    >
                      ▶
                    </button>
                  </div>
                  <div className="relative pl-4 md:pl-6 border-l-2 border-gray-300 w-full">
                    {eachDayOfInterval({ 
                      start: startOfMonth(selectedMonth), 
                      end: endOfMonth(selectedMonth) 
                    }).map((day) => {
                      const dateStr = format(day, 'yyyy-MM-dd');
                      const hasData = calendarDays[dateStr] === 'filled';
                      return (
                        <div key={dateStr} className="flex items-center mb-2 relative">
                          <span
                            className={`absolute -left-1 md:-left-2 w-3 h-3 md:w-4 md:h-4 rounded-full border-2 border-white shadow ${hasData ? 'bg-green-400' : 'bg-red-400'}`}
                            title={hasData ? 'Dzień uzupełniony' : 'Dzień pusty'}
                          ></span>
                          <span className="ml-3 md:ml-4 text-xs md:text-sm font-mono">{dateStr}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Punkty GPS raportu - na całą szerokość */}
      {wybranyRaport && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <MapPin className="w-5 h-5" />
              <span className="text-sm md:text-base">Punkty GPS raportu</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading && <div>Ładowanie punktów...</div>}
            {!loading && (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs md:text-sm">
                  <thead>
                    <tr>
                      <th className="px-1 md:px-2 py-1">#</th>
                      <th className="px-1 md:px-2 py-1">Zdarzenie</th>
                      <th className="px-1 md:px-2 py-1">LAT</th>
                      <th className="px-1 md:px-2 py-1">LON</th>
                      <th className="px-1 md:px-2 py-1">Data</th>
                      <th className="px-1 md:px-2 py-1">Czas</th>
                      <th className="px-1 md:px-2 py-1">Okres (komentarz)</th>
                      <th className="px-1 md:px-2 py-1">Okolice</th>
                      <th className="px-1 md:px-2 py-1">Przebieg (km)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.isArray(punkty) && punkty.map((pkt, idx) => (
                      <tr key={pkt.id + '-' + pkt.data + '-' + pkt.czas}>
                        <td className="px-1 md:px-2 py-1">{idx + 1}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.zdarzenie}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.lat}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.lon}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.data}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.czas}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.okres_komentarz}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.okolice}</td>
                        <td className="px-1 md:px-2 py-1">{pkt.przebieg_km}</td>
                      </tr>
                    ))}
                    {Array.isArray(punkty) && punkty.length === 0 && <tr><td colSpan={9} className="text-center text-muted-foreground py-4">Brak punktów GPS w tym raporcie.</td></tr>}
                    {!Array.isArray(punkty) && <tr><td colSpan={9} className="text-center text-red-600 py-4">Błąd danych punktów GPS (nieprawidłowa odpowiedź z serwera).</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Samochody;
