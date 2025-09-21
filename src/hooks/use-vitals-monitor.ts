
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from './use-toast';
import type { PatientData, Vitals, Alert, Thresholds } from '../lib/types';
import { generateMockEcgData } from '../lib/utils';
import { assessThresholdBreach } from '../app/actions';
import { db } from '../lib/firebase';
import { doc, setDoc, getDoc, collection, addDoc, getDocs, orderBy, query, limit, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { useAuth } from './use-auth';


const ECG_DATA_LENGTH = 150;

const initialVitals: Vitals = {
    heartRate: null,
    spo2: null,
    systolic: null,
    diastolic: null,
    ecgData: generateMockEcgData(ECG_DATA_LENGTH),
    bodyMovement: 'Still',
    temperature: null,
};


const formSchema = z.object({
  patientName: z.string().default('Akanksha pal singh'),
  patientAge: z.coerce.number().positive().default(21),
  patientContext: z.string().default('Patient has a history of hypertension.'),
  hrMax: z.number().positive().default(120),
  spo2Min: z.number().min(0).max(100).default(92),
  bpSystolicMax: z.number().positive().default(140),
  bpDiastolicMax: z.number().positive().default(90),
  tempMax: z.number().positive().default(38),
});

type FormSchema = z.infer<typeof formSchema>;

export function useVitalsMonitor() {
  const { toast } = useToast();
  const { user } = useAuth();
  const portRef = useRef<SerialPort | null>(null);

  const [mode, setMode] = useState<'test' | 'arduino'>('test');
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [vitals, setVitals] = useState<Vitals>(initialVitals);

  const [patient, setPatient] = useState<PatientData>({
    patientName: 'Akanksha pal singh',
    patientAge: 20,
    patientContext: 'Patient has a history of hypertension.',
  });

  const [thresholds, setThresholds] = useState<Thresholds>({
    hrMax: 120,
    spo2Min: 92,
    bpSystolicMax: 140,
    bpDiastolicMax: 90,
    tempMax: 38,
  });

  const [alerts, setAlerts] = useState<Alert[]>([]);

  const form = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ...patient,
      ...thresholds,
    },
  });

  // Fetch initial data from Firestore
  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const patientDocRef = doc(db, 'users', user.uid);
        const patientDocSnap = await getDoc(patientDocRef);
        if (patientDocSnap.exists()) {
          const patientData = patientDocSnap.data() as PatientData;
          setPatient(patientData);
          form.reset({ ...form.getValues(), ...patientData });
        }

        const thresholdsDocRef = doc(db, 'settings', user.uid); // User-specific thresholds
        const thresholdsDocSnap = await getDoc(thresholdsDocRef);
        if (thresholdsDocSnap.exists()) {
          const thresholdsData = thresholdsDocSnap.data() as Thresholds;
          setThresholds(thresholdsData);
          form.reset({ ...form.getValues(), ...thresholdsData });
        } else {
          // If no settings, create them from default
          const defaultThresholds = {
            hrMax: 120,
            spo2Min: 92,
            bpSystolicMax: 140,
            bpDiastolicMax: 90,
            tempMax: 38,
          };
          await setDoc(thresholdsDocRef, defaultThresholds);
          setThresholds(defaultThresholds);
          form.reset({ ...form.getValues(), ...defaultThresholds });
        }
        
        const alertsCollectionRef = collection(db, 'users', user.uid, 'alerts');
        const q = query(alertsCollectionRef, orderBy('timestamp', 'desc'), limit(20));
        const alertsSnapshot = await getDocs(q);
        const fetchedAlerts = alertsSnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                ...data,
                id: doc.id,
                timestamp: data.timestamp.toDate(),
            } as Alert;
        });
        setAlerts(fetchedAlerts);

      } catch (error) {
        console.error("Error fetching data from Firestore:", error);
        toast({ title: 'Error', description: 'Could not fetch data from database.', variant: 'destructive' });
      }
      setIsLoading(false);
    };

    fetchData();
  }, [user, toast, form]);
  
  const handleThresholdBreach = useCallback(async (vitalSign: string, reading: number, threshold: number) => {
    if (!user) return;
    const alertExists = alerts.some(a => a.vitalSign === vitalSign && Math.abs(new Date(a.timestamp).getTime() - Date.now()) < 30000);
    if(alertExists) return;

    const newAlertData = await assessThresholdBreach({
        vitalSign,
        reading,
        threshold,
        patientContext: `${patient.patientName}, ${patient.patientAge} years old. ${patient.patientContext}`
    });

    if(newAlertData) {
        try {
            const docRef = await addDoc(collection(db, 'users', user.uid, 'alerts'), { ...newAlertData, timestamp: serverTimestamp() });
            const newAlertWithDate = {...newAlertData, id: docRef.id, timestamp: new Date() };
            setAlerts(prev => [newAlertWithDate, ...prev]);
            toast({
                title: `${newAlertWithDate.severity.toUpperCase()} Alert: ${newAlertWithDate.vitalSign}`,
                description: `Reading of ${newAlertWithDate.reading} breached threshold.`,
                variant: newAlertWithDate.severity === 'critical' ? 'destructive' : 'default',
            });
        } catch (error) {
            console.error("Error saving alert to Firestore:", error);
        }
    }
  }, [alerts, patient, toast, user]);

  const processData = useCallback(
    async (newData: Partial<Vitals>) => {
      setVitals(prevVitals => {
        const newEcgPoint = newData.ecgData?.[0] ?? { time: prevVitals.ecgData.length, value: 0 };
        const updatedEcg = [...prevVitals.ecgData.slice(1), newEcgPoint];

        const updatedVitals = {
          heartRate: newData.heartRate ?? prevVitals.heartRate,
          spo2: newData.spo2 ?? prevVitals.spo2,
          systolic: newData.systolic ?? prevVitals.systolic,
          diastolic: newData.diastolic ?? prevVitals.diastolic,
          ecgData: updatedEcg,
          bodyMovement: newData.bodyMovement ?? prevVitals.bodyMovement,
          temperature: newData.temperature ?? prevVitals.temperature,
        };

        // Threshold checking
        if (updatedVitals.heartRate && updatedVitals.heartRate > thresholds.hrMax) {
          handleThresholdBreach('Heart Rate', updatedVitals.heartRate, thresholds.hrMax);
        }
        if (updatedVitals.spo2 && updatedVitals.spo2 < thresholds.spo2Min) {
          handleThresholdBreach('SpO2', updatedVitals.spo2, thresholds.spo2Min);
        }
        if (updatedVitals.systolic && updatedVitals.systolic > thresholds.bpSystolicMax) {
          handleThresholdBreach('Systolic BP', updatedVitals.systolic, thresholds.bpSystolicMax);
        }
        if (updatedVitals.diastolic && updatedVitals.diastolic > thresholds.bpDiastolicMax) {
          handleThresholdBreach('Diastolic BP', updatedVitals.diastolic, thresholds.bpDiastolicMax);
        }
        if (updatedVitals.temperature && updatedVitals.temperature > thresholds.tempMax) {
            handleThresholdBreach('Temperature', updatedVitals.temperature, thresholds.tempMax);
        }

        return updatedVitals;
      });
    },
    [thresholds, handleThresholdBreach]
  );
  
  // Mock data feed effect
  useEffect(() => {
    // Only run mock data if in 'test' mode and not connected to a real device
    if (mode !== 'test' || isConnected) return;

    const intervalId = setInterval(() => {
        const newEcgValue = generateMockEcgData(1)[0].value;
        const movement = ['Still', 'Slight', 'Moderate', 'High'];
        const mockData: Partial<Vitals> = {
            heartRate: 72 + Math.round((Math.random() - 0.5) * 5),
            spo2: 98,
            systolic: 120 + Math.round((Math.random() - 0.5) * 10),
            diastolic: 80 + Math.round((Math.random() - 0.5) * 5),
            ecgData: [{ time: Date.now(), value: newEcgValue }],
            bodyMovement: movement[Math.floor(Math.random() * movement.length)],
            temperature: 36.5 + (Math.random() - 0.5),
        };
        processData(mockData);
    }, 1000);

    return () => clearInterval(intervalId);
  }, [mode, isConnected, processData]);

  const connect = async () => {
    if (!('serial' in navigator)) {
      toast({ title: 'Error', description: 'Web Serial API not supported by your browser.', variant: 'destructive' });
      return;
    }
    if (mode !== 'arduino') {
      toast({ title: 'Info', description: 'Switch to Arduino mode to connect to a device.', variant: 'default' });
      return;
    }

    setIsConnecting(true);
    setConnectionStatus('Awaiting selection...');

    try {
      const port = await navigator.serial.requestPort();
      portRef.current = port;
      setConnectionStatus('Opening port...');
      await port.open({ baudRate: 9600 });
      
      setIsConnected(true);
      setIsConnecting(false);
      setConnectionStatus('Connected');
      toast({ title: 'Success', description: 'Connected to Arduino.' });

      readLoop();
    } catch (error) {
      setIsConnecting(false);
      setConnectionStatus('Disconnected');
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        toast({ title: 'Info', description: 'No device selected.'});
      } else {
        toast({ title: 'Connection Error', description: (error as Error).message, variant: 'destructive' });
      }
    }
  };

  const disconnect = async () => {
    const port = portRef.current;
    if (port && port.readable) {
      // Reader cancellation will be handled in readLoop
    }
    if (port) {
      await port.close();
      portRef.current = null;
    }
    setIsConnected(false);
    setConnectionStatus('Disconnected');
    setVitals(initialVitals); // Reset to initial state on disconnect
    toast({ title: 'Disconnected', description: 'Disconnected from device.' });
  };

  const readLoop = async () => {
    const port = portRef.current;
    if (!port || !port.readable) return;

    const reader = port.readable.getReader();
    let partialData = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        
        const textDecoder = new TextDecoder();
        const text = textDecoder.decode(value);
        
        const combinedData = partialData + text;
        const lines = combinedData.split('\n');
        
        partialData = lines.pop() || '';

        for (const line of lines) {
          if (line.trim()) {
            try {
              const data = JSON.parse(line.trim());
              processData(data);
            } catch (e) {
              console.warn('Could not parse JSON from serial:', line.trim());
            }
          }
        }
      }
    } catch (error) {
      console.error('Read loop error:', error);
      disconnect();
    } finally {
      reader.releaseLock();
    }
  };


  const updatePatientDetails = async (data: { patientName: string, patientAge: number }) => {
    if (!user || !data.patientName || !data.patientAge) return;
    try {
        const docRef = doc(db, 'users', user.uid);
        const newPatientData = { 
            patientName: data.patientName, 
            patientAge: data.patientAge,
        };
        await setDoc(docRef, newPatientData, { merge: true });
        
        setPatient(prev => ({...prev, ...newPatientData}));
        form.reset({ ...form.getValues(), ...newPatientData });

        toast({ title: 'Patient details updated' });
    } catch (error) {
        console.error("Error updating patient details:", error);
        toast({ title: 'Error', description: 'Could not update patient details.', variant: 'destructive' });
    }
  };

  const updatePatientContext = async (context: string) => {
    if (!user || !context) return;
    try {
      const docRef = doc(db, 'users', user.uid);
      await setDoc(docRef, { patientContext: context }, { merge: true });
      setPatient(prev => ({ ...prev, patientContext: context }));
      toast({ title: 'Patient history updated' });
    } catch (error) {
      console.error("Error updating patient context:", error);
      toast({ title: 'Error', description: 'Could not update patient history.', variant: 'destructive' });
    }
  };

  const updateThresholds = async (data: Pick<FormSchema, 'hrMax' | 'spo2Min' | 'bpSystolicMax' | 'bpDiastolicMax' | 'tempMax'>) => {
    if (!user) return;
    try {
      const docRef = doc(db, 'settings', user.uid);
      await setDoc(docRef, data, { merge: true });
      setThresholds(prev => ({...prev, ...data}));
      toast({ title: 'Thresholds Updated' });
    } catch (error) {
      console.error("Error updating thresholds:", error);
      toast({ title: 'Error', description: 'Could not update thresholds.', variant: 'destructive' });
    }
  };
  
  const dismissAlert = async (alertId?: string) => {
    if (!alertId || !user) return;
    try {
        const docRef = doc(db, 'users', user.uid, 'alerts', alertId);
        await deleteDoc(docRef);
        setAlerts(prev => prev.filter(a => a.id !== alertId));
    } catch (error) {
        console.error("Error deleting alert from Firestore:", error);
        toast({ title: 'Error', description: 'Could not dismiss alert.', variant: 'destructive' });
    }
  };
  
  const markAlertsAsRead = () => {
    // This is a client-side only action for now.
    // To persist, you would need to update the 'isRead' field in Firestore for each alert.
    setAlerts(prev => prev.map(a => ({...a, isRead: true})));
  };

  const handleSetMode = (newMode: 'test' | 'arduino') => {
    if (isConnected) {
        toast({ title: 'Info', description: 'Disconnect from the device to change modes.', variant: 'default' });
        return;
    }
    setMode(newMode);
    if (newMode === 'arduino') {
        // Clear vitals when switching to arduino mode
        setVitals(initialVitals);
    }
  };


  return {
    state: {
      vitals,
      patient,
      thresholds,
      alerts,
      connectionStatus,
      isConnected,
      isConnecting,
      isLoading,
      mode,
    },
    actions: {
      connect,
      disconnect,
      updatePatientDetails,
      updatePatientContext,
      updateThresholds,
      dismissAlert,
      markAlertsAsRead,
      setMode: handleSetMode,
    },
    form,
  };
}

    

    
