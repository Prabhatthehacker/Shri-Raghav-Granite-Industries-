import React, { useState } from 'react';
import { Image, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Btn, Card, Chips, Empty, Field, Line, Screen, confirmAction, useAction } from '../src/ui';
import { useQuery } from '../src/db/useQuery';
import { useDb } from '../src/db/DbProvider';
import { useAuth } from '../src/state/store';
import { audit } from '../src/services/common';
import { can } from '../src/core/rbac';

const CATS = ['Purchase invoice', 'Sales invoice', 'Weighbridge slip', 'Vehicle document', 'Insurance', 'Permit', 'GST document', 'Machine service', 'Other'];
export default function Vault() {
  const db = useDb(), run = useAction(), user = useAuth(s => s.user)!;
  const [cat, setCat] = useState('Other'); const [title, setTitle] = useState(''); const [q, setQ] = useState(''); const [fc, setFc] = useState<string>('All');
  const { rows } = useQuery<any>('SELECT * FROM documents WHERE (title LIKE ? OR category LIKE ?) AND (?=\'All\' OR category=?) ORDER BY id DESC', [`%${q}%`, `%${q}%`, fc, fc]);
  const dir = `${FileSystem.documentDirectory}vault/`;
  const store = async (uri: string, name: string, mime?: string | null) => {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
    const dest = `${dir}${Date.now()}_${name.replace(/[^\w.\-]+/g, '_')}`;
    await FileSystem.copyAsync({ from: uri, to: dest });
    const r = await db.runAsync('INSERT INTO documents(category,title,file_uri,mime) VALUES(?,?,?,?)', cat, title.trim() || name, dest, mime ?? null);
    await audit(db, user.id, 'create', 'documents', r.lastInsertRowId);
    setTitle('');
  };
  const ok = can(user.role, 'manage_vault');
  return (
    <Screen top={false}>
      {ok && (
        <Card title="Add document">
          <Chips label="Category" options={CATS.map(c => ({ value: c, label: c }))} value={cat} onChange={setCat} />
          <Field label="Title" value={title} onChangeText={setTitle} />
          <Btn label="Pick file" onPress={() => run(async () => {
            const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
            if (!r.canceled) await store(r.assets[0].uri, r.assets[0].name, r.assets[0].mimeType);
          })} />
          <Btn kind="ghost" label="Pick photo" onPress={() => run(async () => {
            const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
            if (!r.canceled) await store(r.assets[0].uri, r.assets[0].fileName ?? 'photo.jpg', r.assets[0].mimeType);
          })} />
        </Card>
      )}
      <Field label="Search" value={q} onChangeText={setQ} />
      <Chips options={['All', ...CATS].map(c => ({ value: c, label: c }))} value={fc} onChange={setFc} />
      <Card title="Documents">
        {rows.length === 0 ? <Empty text="No documents" /> : rows.map(d => (
          <View key={d.id}>
            <Line left={d.title} sub={`${d.category} · ${d.added_at}`} />
            {d.mime?.startsWith('image') ? <Image source={{ uri: d.file_uri }} style={{ height: 120, borderRadius: 8, marginVertical: 6 }} resizeMode="cover" /> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn small kind="ghost" label="Open / share" onPress={() => run(() => Sharing.shareAsync(d.file_uri))} />
              {user.role === 'owner' && <Btn small kind="danger" label="Remove" onPress={() => confirmAction('Remove document', 'The file record and stored copy will be deleted.', () => run(async () => {
                await FileSystem.deleteAsync(d.file_uri, { idempotent: true }); await db.runAsync('DELETE FROM documents WHERE id=?', d.id); await audit(db, user.id, 'delete', 'documents', d.id, d.title);
              }))} />}
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
