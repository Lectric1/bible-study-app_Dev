// Single-node event card as a PDF page.
// Lazy-loaded via dynamic import. Reuses cardSections.js for field layout.

import React from 'react';
import {
    Document, Page, View, Text, Image, StyleSheet,
} from '@react-pdf/renderer';
import { getCardSections } from '../utils/cardSections.js';

const KIND_LABELS = {
    event: 'Event', span: 'Span', person: 'Person', place: 'Place',
    covenant: 'Covenant', book: 'Book', political: 'Political',
    theme: 'Theme', period: 'Period',
};

function safeImageUrl(url) {
    if (!url) return null;
    if (url.startsWith('https://') || url.startsWith('data:image/')) return url;
    return null;
}

export default function EventCardPdf({ node, edges, nodeLabelMap, blackAndWhite = false }) {
    const sections = getCardSections(node, edges, nodeLabelMap);
    const img = safeImageUrl(node.image);

    return (
        <Document title={node.label} author={node.source?.[0]}>
            <Page size="LETTER" style={styles.page}>
                {/* Header */}
                <View style={styles.header}>
                    {img && (
                        <Image src={img} style={styles.image} />
                    )}
                    <View style={styles.headerText}>
                        <Text style={styles.title}>{node.label}</Text>
                        <Text style={styles.kind}>
                            {KIND_LABELS[node.kind] || node.kind}
                            {node.subtype ? ` · ${node.subtype}` : ''}
                        </Text>
                    </View>
                </View>

                {/* Sections */}
                <View style={styles.body}>
                    {sections.map((sec) => (
                        <View key={sec.title} style={styles.section}>
                            <Text style={styles.sectionTitle}>{sec.title}</Text>
                            {sec.fields.map((f, i) => (
                                <View key={i} style={styles.fieldRow}>
                                    <Text style={styles.fieldLabel}>{f.label}</Text>
                                    <Text style={styles.fieldValue}>{f.value}</Text>
                                </View>
                            ))}
                        </View>
                    ))}

                    {!sections.length && (
                        <Text style={styles.empty}>No additional details.</Text>
                    )}
                </View>

                {/* Footer */}
                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        {node.time?.derived?.start != null
                            ? `${node.time.derived.start}${node.time.derived.end != null ? `–${node.time.derived.end}` : ''}${node.time.derived.chronology ? ` (${node.time.derived.chronology})` : ''}`
                            : ''}
                        {node.source?.length ? `  ·  ${node.source.join('; ')}` : ''}
                    </Text>
                </View>
            </Page>
        </Document>
    );
}

const styles = StyleSheet.create({
    page: {
        padding: 40,
        backgroundColor: '#ffffff',
        flexDirection: 'column',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#e5e5e5',
        paddingBottom: 12,
    },
    image: {
        width: 60,
        height: 60,
        borderRadius: 6,
        marginRight: 12,
    },
    headerText: {
        flex: 1,
    },
    title: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#1a1a1a',
        marginBottom: 2,
    },
    kind: {
        fontSize: 11,
        color: '#6b7280',
    },
    body: {
        flex: 1,
    },
    section: {
        marginBottom: 14,
    },
    sectionTitle: {
        fontSize: 9,
        fontWeight: 'bold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        color: '#b45309',
        marginBottom: 4,
    },
    fieldRow: {
        flexDirection: 'row',
        marginBottom: 2,
    },
    fieldLabel: {
        width: 90,
        fontSize: 10,
        color: '#6b7280',
    },
    fieldValue: {
        flex: 1,
        fontSize: 10,
        color: '#1a1a1a',
    },
    empty: {
        fontSize: 10,
        fontStyle: 'italic',
        color: '#9ca3af',
    },
    footer: {
        borderTopWidth: 1,
        borderTopColor: '#e5e5e5',
        paddingTop: 8,
        marginTop: 12,
    },
    footerText: {
        fontSize: 9,
        color: '#9ca3af',
    },
});
