import { ViewTransition } from 'react';
import { Library } from './library';

export default function LibraryPage() {
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Library</h1>
                <Library />
            </section>
        </ViewTransition>
    );
}
